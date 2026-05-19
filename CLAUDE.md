# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

库房进销存管理系统（shopm-inventory）——面向制造业的单机版桌面进销存应用，覆盖采购、生产、销售、退货全流程。离线运行，数据存储在本地 SQLite，无网络依赖。

## 常用命令

```bash
npm run dev          # 开发模式启动（electron-vite dev）
npm run build        # 生产构建（electron-vite build）
npm run build:win    # 构建 Windows 安装包（NSIS）
npm run rebuild      # 重编译原生模块（better-sqlite3）
```

## 技术栈

- **Electron 32** + **Vue 3**（JavaScript，非 TypeScript）+ **Element Plus**
- **Pinia**（已初始化，stores 目录尚无内容）
- **Vue Router 4**（hash 模式）
- **better-sqlite3**（WAL 模式，数据库位于 `userData/data.db`）
- **electron-vite** 构建，**electron-builder** 打包（NSIS）

## 代码结构

### 主进程 `main/`
- `index.js` — 入口，创建 BrowserWindow，注册 IPC，初始化数据库
- `preload.js` — contextBridge 暴露 `window.electronAPI`
- `database/connection.js` — SQLite 连接（WAL，5s busy timeout，FK 开启）
- `database/schema.js` — 迁移系统，版本追踪（schema_version 表）
- `ipc/` — 按业务域分模块：materials, products, suppliers, customers, bom, purchase, production, sales, returns, inventory, reports, excel, migration
- `utils/lock.js` — 悲观锁（30 分钟过期，基于 locks 表）
- `utils/orderNo.js` — 单据号生成（PO/WO/SO/PR/SR 前缀 + 序号）

### 渲染进程 `renderer/`
- `main.js` — Vue 应用引导（Pinia、Router、Element Plus zh-CN）
- `api/index.js` — `safeInvoke()` 封装 IPC 调用
- `router/index.js` — 20+ 路由，按业务域分组，懒加载
- `components/layout/` — AppLayout（header + sidebar + content）
- `views/` — 各业务视图：master/（基础数据）、purchase/、production/、sales/、inventory/、returns/、reports/、system/（数据迁移）

## IPC 通信模式

前端调用 `window.electronAPI.{namespace}.{method}()` → preload 转发 `ipcRenderer.invoke('{namespace}:{method}', ...)` → 主进程 handler 返回 `{success, data}` 或 `{success: false, message}`。

新增 IPC 需同时修改：`main/ipc/` 下的 handler 模块 + `main/preload.js` 暴露方法 + `main/ipc/index.js` 注册。

## 数据库

- 16 张表，详见 `main/database/schema.js` 中的 DDL
- 迁移通过 schema.js 中的 version 比较自动执行
- 业务锁：悲观锁，resource_type + resource_id 唯一约束，30 分钟自动回收

## 数据迁移模块

- 位置：侧边栏「系统工具 > 数据迁移」
- 导出：将所有业务表（21 张）序列化为 JSON 文件，包含 schema 版本号和导出时间
- 导入：读取 JSON 文件，事务内关闭 FK → 清空表 → 批量插入 → 开启 FK，导入后刷新页面
- 导入前弹出二次确认，导入后覆盖当前全部数据
- 后端 IPC：`main/ipc/migration.js`，前端页面：`renderer/views/system/DataMigration.vue`

## 关键规范

- 所有 UI 文案使用中文，Element Plus 配置为 zh-CN
- 前端组件统一使用 `<script setup>`（Composition API）
- 主进程使用 CommonJS（require/module.exports），渲染进程使用 ES modules
- 安全：nodeIntegration 关闭，contextIsolation 开启，CSP 头已设置
- 数据库路径：`app.getPath('userData')/data.db`，非项目目录

## 技术规格文档

完整业务规则、数据模型、流程设计见 `SPEC.md`（617 行），包含采购/生产/销售/退货全流程、库存规则、BOM 管理、导入导出、报表规格等。开发新功能前应先查阅对应章节。
