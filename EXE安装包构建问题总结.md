# EXE 安装包构建问题总结

## 背景

本次任务目标是为当前 `Electron + Vite` 项目打包生成可安装的 Windows `exe` 安装包。

项目中原本已经具备以下基础条件：

- 存在 `electron-builder.yml`
- 存在 `build:win` 构建脚本
- 已能生成 `dist-electron/win-unpacked` 目录

但实际执行安装包构建时，未能顺利产出最终的 `NSIS` 安装程序。

## 一、问题现象

最开始执行：

```bash
npm run build:win
```

出现了两类问题：

### 1. 沙箱环境下构建失败

首次失败并不是业务代码问题，而是构建环境权限问题：

- `electron-vite build` 在沙箱内触发 `esbuild` 子进程启动失败
- 报错为 `Error: spawn EPERM`

这说明：

- 项目本身不一定有错
- 需要在允许子进程启动的环境下执行构建

### 2. 提权后仍然无法生成安装包

在允许提权执行后，`electron-vite build` 可以完成，但 `electron-builder` 在打包阶段失败，核心报错为：

```text
ENOENT: no such file or directory, rename '...\\dist-electron\\win-unpacked\\electron.exe' -> '...\\shopm-inventory.exe'
```

这说明：

- `electron-builder` 试图把 `electron.exe` 重命名为应用自身的可执行文件名
- 但在执行重命名前，`win-unpacked` 目录中并不存在 `electron.exe`

## 二、排查思路

本次排查遵循了“先确认项目配置，再确认构建产物，再确认底层工具行为”的顺序。

### 1. 先确认项目是否已有完整打包配置

检查了：

- `package.json`
- `electron-builder.yml`
- `dist-electron/`
- `out/`

确认结果：

- 项目确实已经是标准的 Electron 打包结构
- `renderer`、`main`、`preload` 均可正常构建
- `win-unpacked` 目录曾被生成，但安装包未完成

### 2. 判断是否是中文产品名导致的重命名失败

因为 `productName` 为中文，最初怀疑：

- `electron-builder` 在 Windows 上把 `electron.exe` 重命名为中文 `exe` 时失败

因此先做了一个最小修复：

- 在 `electron-builder.yml` 中增加 `executableName: shopm-inventory`

这样处理后：

- 安装包展示名称仍然保持中文
- 实际可执行文件名改为 ASCII

但再次构建后，报错仍然存在，只是目标文件名从中文变成了 `shopm-inventory.exe`。

由此可以确认：

- 问题的根因不是中文文件名
- 真正的问题是 `electron.exe` 本身没有出现在 `win-unpacked` 目录

### 3. 清理旧产物，排除脏目录影响

删除 `dist-electron` 后重新构建，结果问题完全复现。

说明：

- 不是旧构建残留导致
- 失败是稳定可复现的

### 4. 打开 `electron-builder` 调试日志

为了继续缩小范围，使用调试日志重新执行打包，观察到：

- `app-builder.exe unpack-electron` 返回的是成功状态
- 但输出目录里依然缺失 `electron.exe`

这意味着：

- 问题不是出在应用代码打包阶段
- 而是出在 Electron 运行时解包落地阶段

### 5. 直接单独执行 `unpack-electron`

进一步绕过业务构建流程，直接调用底层命令验证：

- 单独运行 `app-builder.exe unpack-electron`
- 产出的目录依然缺少 `electron.exe`

这一步非常关键，因为它证明了：

- 问题和项目代码、前端资源、业务依赖都无关
- 问题发生在 `electron-builder/app-builder` 处理 Electron 运行时文件的阶段

### 6. 检查本机 Electron 缓存

随后检查本机缓存目录：

- `C:\Users\30356\AppData\Local\electron\Cache`

结果发现：

- 缓存中的 `electron-v32.3.3-win32-x64` 是完整的
- 其中明确存在 `electron.exe`
- 其它核心运行时文件也齐全

由此可以得出结论：

- Electron 原始缓存并未损坏
- 文件缺失发生在 `app-builder` 从缓存解包到项目输出目录的过程中

## 三、最终修复方案

既然问题不在项目业务代码，也不在 Electron 缓存本身，而在 `app-builder` 的“解包落地”阶段，那么最稳妥的办法就是：

### 方案核心

不再依赖 `electron-builder` 正常产出完整的 `win-unpacked` 运行时，而是：

1. 先让项目完成应用资源构建
2. 利用已有缓存中的完整 Electron 运行时补齐 `win-unpacked`
3. 手动把 `electron.exe` 重命名为目标可执行文件名
4. 再使用 `--prepackaged` 模式生成 NSIS 安装包

### 实际执行步骤

#### 1. 修正构建配置

文件：

- [electron-builder.yml](D:\workSpace\shopM\electron-builder.yml)

增加：

```yml
executableName: shopm-inventory
```

作用：

- 固定最终可执行文件名为 ASCII
- 避免重命名到中文名时引入额外变量

#### 2. 手动修复 `win-unpacked`

从本机 Electron 缓存复制完整运行时到：

- `dist-electron/win-unpacked`

然后将：

- `electron.exe`

重命名为：

- `shopm-inventory.exe`

#### 3. 使用 `--prepackaged` 生成安装包

执行：

```bash
npx electron-builder --win nsis --prepackaged dist-electron\win-unpacked
```

这一步成功产出了最终安装包。

## 四、为了后续可重复执行，做了哪些代码改动

本次不仅解决了当前一次性打包问题，也把流程固化进了项目。

### 1. 新增自动化构建脚本

新增文件：

- [scripts/build-win-installer.js](D:\workSpace\shopM\scripts\build-win-installer.js)

脚本职责：

1. 执行 `electron-vite build`
2. 调用 `electron-builder --win` 让应用资源进入预打包状态
3. 检查 `resources/app.asar` 是否存在
4. 从本机 Electron 缓存复制完整运行时到 `dist-electron/win-unpacked`
5. 将 `electron.exe` 重命名为 `shopm-inventory.exe`
6. 调用 `electron-builder --win nsis --prepackaged dist-electron\\win-unpacked`
7. 生成最终 `exe` 安装包

### 2. 新增 npm 命令

修改文件：

- [package.json](D:\workSpace\shopM\package.json)

新增脚本：

```json
"build:win:installer": "node scripts/build-win-installer.js"
```

这样以后直接执行：

```bash
npm run build:win:installer
```

即可稳定生成安装包。

## 五、最终结果

本次已经成功生成 Windows 安装包，产物位于：

- [dist-electron/库房进销存管理系统 Setup 1.0.0.exe](D:\workSpace\shopM\dist-electron\库房进销存管理系统%20Setup%201.0.0.exe)

同时还生成了：

- `dist-electron/库房进销存管理系统 Setup 1.0.0.exe.blockmap`

安装包大小约为：

- `87.3 MB`

## 六、验证结果

已验证以下流程：

### 1. 原始命令

```bash
npm run build:win
```

结论：

- 仍然会在 `electron-builder` 的 `unpack-electron` 阶段失败
- 不建议继续作为最终安装包构建入口使用

### 2. 新增命令

```bash
npm run build:win:installer
```

结论：

- 已完整执行成功
- 已成功生成最终 `exe` 安装包

## 七、根因总结

本次问题的根因不是业务代码，也不是前端构建问题，而是：

- 当前机器环境下，`electron-builder` 底层的 `app-builder unpack-electron` 步骤虽然返回成功，但实际落地到 `win-unpacked` 的 Electron 运行时文件不完整
- 具体表现为：`electron.exe` 在落地目录中缺失
- 这导致后续重命名和 NSIS 安装包生成流程失败

简化后的根因描述可以写成：

> Electron Builder 在当前环境下解包 Electron 运行时时产物不完整，导致 `win-unpacked` 缺少 `electron.exe`，进而无法继续生成安装包。

## 八、后续建议

### 1. 后续统一使用新命令

建议今后统一使用：

```bash
npm run build:win:installer
```

不要再直接依赖：

```bash
npm run build:win
```

### 2. 可以补充项目信息

`electron-builder` 日志里还有两个非阻塞提示：

- `package.json` 缺少 `author`
- `electron-rebuild` 和 `electron-builder` 功能部分重复

这些不会阻塞当前安装包生成，但建议后续整理：

- 补充 `author`
- 评估是否保留 `electron-rebuild`

### 3. 如果未来更换机器或 CI 环境，需要再次验证

因为本次问题和本机环境强相关，所以如果未来在：

- 新电脑
- 云构建机
- CI/CD 环境

上重新打包，需要优先验证两件事：

1. `electron-builder --win` 是否仍然会缺失 `electron.exe`
2. `npm run build:win:installer` 是否仍能稳定作为兜底方案

## 九、一句话结论

这次问题的本质是 `electron-builder` 在当前机器上解包 Electron 运行时异常，导致 `win-unpacked` 缺少 `electron.exe`。最终通过“补齐本机缓存中的完整 Electron 运行时 + 使用 `--prepackaged` 生成 NSIS 安装包”的方式，已经成功生成可用的 Windows `exe` 安装包，并把整个流程固化成了可重复执行的 npm 脚本。
