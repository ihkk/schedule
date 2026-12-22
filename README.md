# Schedule Canvas

用于制作项目进度日历的单页 Web App。

## 启动

在项目目录运行：

```bash
npm run dev
```

然后打开 <http://localhost:4173>。

## 已支持

- 自定义标题、起始日期和显示周数
- 周六蓝色、周日红色
- 日本祝日、振替休日和国民の休日自动标红并显示名称
- 单日事件与跨日、跨周任务箭头
- 主任务颜色分类及日历外图例
- 浏览器本地自动保存
- PNG、打印和 PDF 导出

## Firebase 云端版

本机 HTTP 和 file 预览仍然只使用本地存储。HTTPS 版使用 Firebase Hosting
提供的 `/__/firebase/init.json`，需要启用 Google 登录和 Realtime Database。
在专用 Firebase 项目中注册 Web 应用，创建数据库，启用 Authentication 的 Google
提供商，并确认站点域名已授权。使用已登录的 Firebase CLI：

```bash
firebase deploy --project PROJECT_ID --only database,hosting
```

部署前确认默认 Hosting 站点和数据库属于本应用：上述命令会替换站点和数据库规则。
云端工作区按 UID 存储在 `schedules/<uid>`，登录时读取，修改时按版本提交。
多设备编辑发生冲突时请先导出备份，再刷新读取云端版本。
迁移：在原浏览器原地址导出全部视图 JSON，登录网站后导入，等待同步完成。
