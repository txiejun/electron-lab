# 从零上手 Electron：用 React 写一个能在两个窗口和托盘里同步的计数器

在 React 里做一个计数器，只要给按钮绑上 `setCount(n => n + 1)`。现在加三个需求：

- 从首页再开一个窗口，两个窗口里的数字要始终一致。
- 把窗口都藏起来，在系统托盘里点「计数 +1」，再打开时数字也得对。
- 彻底退出应用，明天再打开，接着上次的数字计数。

你会把 `count` 放在哪儿？

如果把它放进 React Context，第二个窗口有自己的组件树。如果把两个窗口都关掉，托盘又该去哪里找这个 Context？

这个项目的做法是 **让主进程持有计数，窗口和托盘只负责发起操作、展示结果**。顺着这一个数字走一遍，Electron 的窗口管理、进程通信、权限隔离和本地存储就能串到一起了。

本文基于 Electron Hello World 1.0.0，使用 Electron 45.7.0、electron-vite 6、React 19、TypeScript 和 Ant Design 6。熟悉 React 的同学可以直接从下面的实验开始。

## 1. 先跑起来，做个一分钟实验

### 跟着文章读源码

本项目要求 Node.js 22.12 及以上，使用 pnpm 10.33.4。使用自带 Corepack 的 Node.js 22 时，可以先执行 `corepack enable pnpm`。有仓库访问权限后，在终端执行：

```sh
git clone https://github.com/txiejun/electron-helloworld.git
cd electron-helloworld
pnpm install --frozen-lockfile
pnpm dev
```

首次安装会下载 Electron。以后只改页面，直接执行 `pnpm dev` 即可。看到「Hello, Electron!」后，按顺序试一遍：

| 操作 | 预期现象 | 值得追问 |
| --- | --- | --- |
| 在窗口 A 重置，再点一次加号 | A 显示 1 | 谁计算了新值？ |
| 点「新建窗口」 | B 一打开就显示 1 | B 错过了第一次点击，怎么知道当前值？ |
| 在 B 点一次加号 | A 和 B 都显示 2 | B 的返回值怎么传给 A？ |
| 在系统托盘菜单选「计数 +1」 | 两个窗口一起变成 3 | 没有页面发请求，谁通知窗口？ |
| 在托盘选「退出应用」，再运行 `pnpm dev` | 首页仍显示 3 | 进程退出后，数字存在哪儿？ |

注意最后一步要真正退出。默认设置下，点主窗口的关闭按钮只会隐藏它，无法验证数据是否已经落盘。

### 想自己从空目录建一个项目？

在另一个目录用 [electron-vite 脚手架](https://electron-vite.org/guide/) 创建 React + TypeScript 项目：

```sh
pnpm create @quick-start/electron electron-demo --template react-ts
cd electron-demo
pnpm install
pnpm dev
```

创建时如果询问是否添加自动更新插件、是否启用下载镜像，初次练习可都选 No。如果网络需要镜像，再按实际情况启用。脚手架提供基础窗口和示例页面。先改一下渲染入口里的标题，保存并观察热更新，再找到创建 `BrowserWindow` 的地方调整初始宽度，重启看效果。前者改的是网页，后者改的是承载网页的原生窗口。

下面的七个页面、`window.desktop`、计数器和更新流程都是示例仓库自己实现的。下文代码按文件节选，省略了部分导入和无关分支，适合打开仓库对照阅读。

## 2. 面对三个入口文件，先弄清代码在哪儿运行

Electron 把 Chromium 和 Node.js 放进了桌面应用。Chromium 负责显示网页，主进程可以使用 Node.js 和 Electron 的原生 API。你在终端运行的 Node.js 用来跑开发工具，应用还有自己内置的 Node.js。因此，终端的 `node -v` 和首页版本卡片显示不同数字也很正常。

先看这张图。箭头上的文字就是稍后可以在源码里搜索的名字。

```text
窗口 A  React ↔ Preload ──┐
                         ├── IPC ── 主进程 ── electron-store
窗口 B  React ↔ Preload ──┘            ├── 托盘菜单、系统通知、文件对话框
                                     └── 父子消息 ↔ Utility Process
```

- **主进程（Main）** 管理应用的生命周期。它创建窗口、维护计数、接收托盘点击，也负责应用退出时的清理。
- **渲染进程（Renderer）** 运行网页。这里每个窗口各有一份 React 状态，窗口 A 切到设置页，B 可以继续停在首页。
- **预加载脚本（Preload）** 在网页脚本之前运行，位于渲染进程中。开启上下文隔离后，它和网页使用不同的 JavaScript 上下文，通过 `contextBridge` 暴露选定的方法。**Preload 本身不占一个独立进程。**
- **实用进程（Utility Process）** 按需创建。本例用它做计算，主进程接收进度，页面负责画进度条。

这也是理解 [Electron 进程模型](https://www.electronjs.org/zh/docs/latest/tutorial/process-model) 的一个捷径。先问「这个状态应该活多久」，再决定代码放哪儿。输入框内容跟着页面走，计数跟着应用走，费时的计算可以单独运行。

### 项目目录怎么读？

```text
electron-helloworld/
├── package.json              # 启动入口、依赖、开发与测试命令
├── electron.vite.config.ts   # 编译主进程、预加载脚本和页面
├── electron-builder.yml      # 安装包格式、图标、额外资源
├── src/
│   ├── main/
│   │   ├── index.ts          # 启动、窗口、托盘、IPC 处理器
│   │   ├── services/         # 参数校验、文件、日志、任务、更新
│   │   └── workers/worker.ts # 后台计算入口
│   ├── preload/index.ts      # 定义 window.desktop
│   ├── shared/contracts.ts   # 请求、响应、事件的 TypeScript 类型
│   └── renderer/
│       ├── index.html        # 页面入口
│       ├── global.d.ts       # 给 Window 补充 desktop 类型
│       └── src/
│           ├── App.tsx       # React 根组件、导航、首页
│           ├── ui.ts         # 订阅和错误处理 Hook
│           └── pages/        # IPC 通信、桌面功能、后台任务等六个页面
├── resources/tray/           # 运行时托盘图标
├── build/                    # 打包用图标和 macOS 权限配置
├── config/                   # 发布配置和体积基准
├── scripts/                  # 构建、更新演练、产物校验
├── tests/                    # 单元测试和真实窗口测试
└── docs/                     # 架构、验收和发布文档
```

初读时只开四个文件就够了。按 `App.tsx → preload/index.ts → main/index.ts → ui.ts` 的顺序读，可以从点击按钮一直跟到界面刷新。

## 3. 从 pnpm dev 到第一个窗口

`package.json` 的 `dev` 脚本执行 `electron-vite dev`，而 `main` 字段指向 `out/main/index.js`。这解释了为什么找不到一个能直接用浏览器打开、同时具备全部桌面能力的 HTML 文件。Electron 先启动主进程，再由主进程决定页面加载在哪里。

在 `src/main/index.ts` 里，应用先申请单实例锁：

```ts
if (!app.requestSingleInstanceLock()) app.quit()
else
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      console.error(e)
      app.exit(1)
    })
```

第二次启动同一配置的应用时，新实例拿不到锁就退出，原实例通过 `second-instance` 事件唤起主窗口。首页的「新建窗口」则直接调用当前主进程里的 `create()`。**一个应用实例完全可以管理多个窗口。**

等到 `app.whenReady()` 完成，`start()` 注册协议处理器、创建存储、注册 IPC 和托盘，最后调用 `create(true)` 创建主窗口。把窗口配置缩到最关键的几行：

```ts
const w = new BrowserWindow({
  width,
  height,
  show: false,
  webPreferences: {
    preload: join(import.meta.dirname, '../preload/index.cjs'),
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    webSecurity: true
  }
})
w.once('ready-to-show', () => w.show())
void w.loadURL(entry)
```

`BrowserWindow` 控制原生窗口的位置、大小和显隐。它的 `webContents` 负责里面的网页，后面给页面发消息也要用它。先隐藏窗口，等页面可以显示时再调用 `show()`，可以减少启动时闪过空白页的情况。

这里还有两个容易踩坑的路径：

1. **Preload 路径按编译产物计算。** 主进程在 `out/main/index.js`，向上一级再找 `preload/index.cjs`。这个文件名来自 `electron.vite.config.ts` 的 CommonJS 输出配置。若页面里 `window.desktop` 是 `undefined`，先查这个文件和预加载报错。
2. **页面地址取决于运行方式。** 开发服务器提供了 `ELECTRON_RENDERER_URL` 时，未打包应用加载该地址。其余情况加载 `app://desktop/`。项目在应用就绪前声明协议，就绪后用 `protocol.handle` 从 `out/renderer` 读取允许的资源，并返回内容安全策略（CSP）。所以构建后的应用无需常驻 Vite 服务。

## 4. 点一次加号，为什么两个窗口都变了？

### 第一步，页面只表达「加一」

在 `src/renderer/src/App.tsx` 的 `Home` 组件里，读取数字和点击按钮是两条独立的路径：

```tsx
const count = useLive(api.counter.get, api.counter.onChange)
const run = useAction()

return (
  <>
    <output data-testid="count">{count ?? '–'}</output>
    <Button onClick={() => run(api.counter.increment)} icon={<PlusOutlined />} />
  </>
)
```

`api` 就是 `window.desktop`，`useAction` 负责捕获调用错误并显示提示。注意这里没有传 `count + 1`。假设 A 和 B 此刻都显示 1，两个窗口各提交「把值设成 2」，最终只增加了一次。各提交一次「加一」，主进程依次处理，就能从 1 走到 2，再走到 3。

### 第二步，Preload 把方法名翻译成 IPC 通道

IPC 是进程间通信。可以把通道名理解为双方约定好的操作名。打开 `src/preload/index.ts`：

```ts
function call<K extends keyof Requests>(channel: K) {
  return async (...args: Parameters<Requests[K]>) => {
    const reply: Reply<ReturnType<Requests[K]>> = await ipcRenderer.invoke(channel, ...args)
    if (!reply.ok) throw new Error(reply.code + ' · ' + reply.message)
    return reply.value
  }
}

const desktop = {
  counter: {
    get: call('counter:get'),
    increment: call('counter:increment'),
    onChange: on('counter:changed')
  }
}
contextBridge.exposeInMainWorld('desktop', desktop)
```

这里的 `on` 是项目封装的订阅函数。先忽略泛型，`call('counter:increment')` 会生成一个函数，点击时才执行 `ipcRenderer.invoke`。主进程返回成功结果，它就取出 `value`。如果收到失败结果，它会抛出带错误码的异常，交给页面处理。

再看泛型就容易了。`src/shared/contracts.ts` 把 `'counter:increment'` 定义成 `() => number`。于是 `Parameters` 推导出空参数列表，`ReturnType` 推导出数字，加上异步调用，页面得到的就是 `() => Promise<number>`。

页面只能使用已暴露的方法，不能自己拼一个通道名让主进程执行。这个限制和窗口里的沙箱、上下文隔离、关闭 Node 集成配合使用。具体原则可参照 [Electron 安全指南](https://www.electronjs.org/zh/docs/latest/tutorial/security)。

### 第三步，主进程先检查请求，再修改数据

TypeScript 能在开发时拦住写错的调用，运行时收到的消息还要再查一遍。`src/main/index.ts` 在所有请求处理器前做了同一项检查：

```ts
if (!allowed(e) || !schemas[channel].safeParse(args).success) {
  log.write('拒绝请求 ' + channel, 'warn')
  return { ok: false, code: 'INVALID', message: '请求来源或参数无效' }
}
```

`allowed` 检查发送者是否属于应用管理的窗口、消息是否来自主框架，以及页面的协议、主机和路径是否匹配入口。`schemas` 来自 `src/main/services/policy.ts`，用 Zod 检查参数。例如 `counter:increment` 只接受空参数列表，`ipc:echo` 只接受一个长度不超过 4096 的字符串。

通过检查后，`'counter:increment': () => change(1)` 执行下面这段代码：

```ts
function change(delta: number) {
  const next = delta === 0 ? 0 : count + delta
  store.set('counter', next)
  count = next
  menu()
  emit('counter:changed', count)
  log.write('Main → Renderer   counter:changed')
  return count
}
```

这七行回答了开头的三个问题：

- **重启后还在**。先用 `electron-store` 写入新值。下次启动时从当前应用的 `userData` 配置中读取，缺失或不是安全整数时回退到 0。
- **托盘也能改**。菜单里的「计数 +1」直接调用 `change(1)`，重置调用 `change(0)`。每次变更后，`menu()` 重建菜单，显示最新数字。
- **两个窗口都能看到**。`emit` 遍历窗口集合，跳过已销毁、尚无地址或地址不匹配的页面，对其余窗口逐个调用 `w.webContents.send(key, value)`。

这里最值得分清的是最后的 `return count` 和前面的 `emit`。**返回值只给发起请求的窗口，广播把最新数字发给所有符合条件的窗口。** 托盘点击根本没有等待返回值的页面，广播照常工作。

### 第四步，新窗口怎么补上错过的消息？

如果 B 在数字变成 1 后才打开，过去的广播不会重播。B 需要读一次当前值，然后持续接收变更。那能不能先查再订阅？

假设 B 查到 1，等待响应期间 A 把数字改成 2。如果此时 B 还没订阅，它就会漏掉这次变化。反过来，先订阅也存在一个细节：如果 B 已经收到了 2，稍后返回的旧查询结果 1 又把它覆盖了怎么办？

看看 `src/renderer/src/ui.ts` 里 `useLive` 的核心部分：

```ts
useEffect(() => {
  let current = true
  const off = subscribe((v) => {
    current = false
    set(v)
  })
  void get().then((v) => {
    if (current) set(v)
  })
  return () => {
    current = false
    off()
  }
}, [get, subscribe])
```

把 `current` 读成「初次查询的结果还能采用吗」就很直观了。先订阅，再查初值。一旦事件到达，初次查询就失去写入资格，后续事件仍可以继续更新。组件卸载时，`off()` 只移除这次注册的监听器，迟到的查询也不会再更新组件。

现在可以解释一个很小的 UI 细节了。加载中的 `count` 是 `undefined`，页面用 `count ?? '–'` 显示短横线。真实的 0 会保留下来。如果写成 `count || '–'`，点重置时就会出现一条横线。

## 5. 在「IPC 通信」页，亲手试三种通信方式

新开一个窗口停在首页，自己切到「IPC 通信」，输入「你好，主进程！」。这三个按钮正好对应 [Electron IPC 教程](https://www.electronjs.org/zh/docs/latest/tutorial/ipc) 中的三种常见需求。

| 按钮 | 调用方向和 API | 观察结果 |
| --- | --- | --- |
| 请求响应 · invoke | 页面经 Preload 调用 `ipcRenderer.invoke`，主进程用 `ipcMain.handle` 处理 | 输入框下方显示「主进程返回　你好，主进程！」 |
| 单向通知 · send | `ipcRenderer.send` 发消息，`ipcMain.on` 接收 | 主进程请求系统显示通知，是否出现横幅还取决于系统权限和专注模式 |
| 广播计数 +1 | 先请求加一，主进程再用各窗口的 `webContents.send` 推送，Preload 用 `ipcRenderer.on` 接收 | 另一个窗口的数字变化，当前页的日志里出现 `counter:changed` |

第三个按钮有个容易读反的细节。看文末第二张截图，列表从上到下是 `counter:increment`、`counter:changed`。日志倒序排列，难道主进程先广播，后收到请求？

回看 `change()` 就明白了。请求处理器先调用 `change(1)`，在函数内部发出广播并记一条日志。等处理器执行完，外层才记下请求通道和耗时。所以这里看到的是 **广播发生的时间和请求处理完成的时间**。如果拿这两条记录推断请求抵达的顺序，就会得出相反的结论。

再试一个失败场景。输入框限制了 240 个字符，但页面限制不能替代主进程校验。可以在本项目窗口的开发者工具 Console 中直接调用已开放的接口：

```js
await window.desktop.echo('hello')          // 返回 'hello'
await window.desktop.echo('a'.repeat(4097)) // 拒绝，错误信息包含 INVALID
```

第二次调用绕过了输入框，依然被主进程拒绝。切到「运行日志」筛选 `ipc:echo` 可以看到拒绝记录。日志里只需要通道名，无需保留用户输入的正文。

## 6. 从网页走到桌面，还要处理哪些问题？

### 关窗后，为什么还能用快捷键叫回来？

点击关闭时，Electron 先触发可以阻止的 `close`。窗口真正销毁后才触发 `closed`。本项目把「该不该隐藏」提取成了一个很短的判断：

```ts
// src/main/services/policy.ts
export const shouldHide = (state: Exit, tray: boolean) => state === 'running' && tray
```

主窗口会先保存位置和大小。满足条件时，处理器调用 `event.preventDefault()` 和 `w.hide()`，窗口仍在，可以通过托盘或已注册的 Cmd / Ctrl + Shift + H 再次显示。第二窗口则正常销毁，在 `closed` 时从窗口集合中移除。

如果无条件拦截关闭，点击「退出应用」也可能变成隐藏。为此，托盘退出前会先设置 `exit = 'quitting'`。安装更新和系统关机也有各自的状态。到 `will-quit` 时，应用清除更新定时器、注销全局快捷键、取消任务并销毁托盘。

### 打开本地文件，页面需要拿到绝对路径吗？

首页「打开文件」最终调用 `window.desktop.system.openTextFile()`。注意它没有路径参数。主进程打开系统文件选择器，用户选完后才读取文件。共享契约把可返回的内容限定得很清楚：

```ts
// src/shared/contracts.ts 中 Requests 的一个字段
'system:file': () => { name: string; text: string } | null
```

用户取消就返回 `null`。选中文件后，`src/main/services/system.ts` 检查扩展名、普通文件类型和大小，再严格按 UTF-8 解码，最后在 `finally` 中关闭文件句柄。

这里有个很实用的写法。上限是 2 MiB，代码却分配了 `Buffer.alloc(max + 1)`。因为检查完文件大小，文件仍可能继续增长，例如正在写入的日志。多读一个字节就能发现超限，又不必把整个文件读进内存。

### 后台任务为什么不直接写成 async 函数？

给同步计算套上 `async`，计算时仍会占用当前线程。这个示例把分批计算放在独立的 Utility Process，主进程只追踪当前任务。下面是 `src/main/services/task.ts` 中的进度处理：

```ts
const worker = utilityProcess.fork(join(import.meta.dirname, 'worker.js'))
child = worker
set({ id, status: 'running', progress: 0 })
worker.on('message', (progress: number) => {
  if (worker !== child) return
  set({ ...state, progress })
  if (progress === 100) stop('done')
})
```

工作进程用 `process.parentPort.postMessage(progress)` 报进度。主进程通过 `task:changed` 广播，页面又复用了计数器的 `useLive`。所以切换页面后再回来，也能读到最新进度。

为什么要判断 `worker !== child`？假设刚取消任务 A 就启动了 B，A 最后一条迟到的进度不能覆盖 B。反过来，页面取消任务时也要提交任务 ID，避免旧页面误取消新任务。

可以点一次「模拟异常」。工作进程会在进度推进到 30 时主动退出，页面会显示「工作进程异常退出」。这时再点「启动任务」，无需重启整个应用。

## 7. 从开发窗口到安装包

第一次运行 `pnpm run build` 后，打开 `out/` 看一眼。它有四个值得记住的产物：

| 编译产物 | 谁使用它 |
| --- | --- |
| `out/main/index.js` | Electron 按 `package.json` 的 `main` 字段启动 |
| `out/main/worker.js` | 主进程按相邻路径启动后台进程 |
| `out/preload/index.cjs` | 每个窗口按 `webPreferences.preload` 加载 |
| `out/renderer/index.html` 和 `assets/` | 自定义协议处理器读取并交给 Chromium |

有了这些文件，还需要把 Electron 运行时、应用代码和资源组合成用户可以安装的包。项目使用 electron-builder，托盘图标通过 `extraResources` 单独复制。因此开发时从项目的 `resources/tray` 取图标，打包后则从 `process.resourcesPath` 下的 `tray` 读取。

在项目根目录按需运行以下命令。最后三条按本机目标平台选一条，构建脚本会重建对应的测试输出目录。

```sh
pnpm test                   # 单元测试
pnpm run test:e2e           # 先构建，再启动真实 Electron 窗口
pnpm run size:check         # 检查已有构建的体积和重复依赖

pnpm run build:mac:arm64    # Apple Silicon
pnpm run build:mac:x64      # Intel Mac
pnpm run build:win          # Windows x64
```

macOS 生成 DMG 和 ZIP，分别用于首次安装和更新。Windows 使用 NSIS 安装包。本地测试包只供演练，正式分发还要处理签名、公证等平台要求。

如果在开发窗口点开「自动更新」，你会看到更新已关闭。这是项目有意区分开发环境和安装版的结果。要观察更新，可以按 [README 的本地升级演练](../README.md) 构建两个版本，让旧版从本机测试服务下载新版。正式发布流程见[发布手册](release.md)。

## 8. 留一道练习：给托盘加一个「计数 −1」

打开 `src/main/index.ts`，在菜单模板的「计数 +1」下面加一项：

```ts
{ label: '计数 −1', click: () => change(-1) },
```

重启后同时打开两个窗口，点一次托盘里的减一，再彻底退出并重启。检查菜单上的值、两个窗口的值和重启后的值是否一致。

这个功能只需要改一行，因为托盘和计数逻辑都在主进程里。换个需求，如果要让网页发起一种全新的操作，就要依次考虑共享类型、参数校验、主进程处理器、Preload 接口和页面调用。**判断是否需要 IPC，先看调用方和数据的持有者是不是在同一个进程。**

## 9. 项目运行截图与源码

以下截图来自 macOS arm64 上实际运行的 Electron 窗口。

**首页 · 两个窗口各点一次加号**

先在主窗口加到 1，再在新窗口点加号。回到主窗口，数字已经同步为 2。

![Electron 首页显示运行时版本、计数 2 和新建窗口等快捷操作](images/electron-home.png)

**IPC 通信 · 一次回显和一次广播**

「你好，主进程！」显示在响应区。对照下方的通道名，可以区分文本请求、计数请求和状态广播。

![IPC 页面显示主进程回显以及 ipc:echo、counter:increment 和 counter:changed 记录](images/electron-ipc.png)

**后台任务 · 深色模式下的进度推送**

截图时任务运行到 58%，「取消任务」可用。

![深色主题下独立工作进程的实时进度为 58%](images/electron-task.png)

**项目地址**：[txiejun/electron-helloworld](https://github.com/txiejun/electron-helloworld)（需使用有仓库访问权限的 GitHub 账号）。
