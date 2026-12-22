// Local and file previews never connect to Firebase.
if (hosted) {
  const account = $("#account");
  const login = $("#googleLogin");
  const logout = $("#logout");
  const status = $("#syncStatus");
  account.hidden = false;
  document.body.classList.add("locked");
  login.disabled = true;
  status.textContent = "正在连接 Firebase…";
  let pending = false;
  let session = null;

  function readWorkspace(payload) {
    const saved = JSON.parse(payload);
    if (!Array.isArray(saved.views) || !saved.views.length) throw Error("Invalid workspace");
    const seen = new Set();
    for (const view of saved.views) {
      if (typeof view.name !== "string" || typeof view.id !== "string" || seen.has(view.id)) {
        throw Error("Invalid view");
      }
      seen.add(view.id);
      // Reuse import validation and replace untrusted category/event IDs.
      view.data = importCalendar(view.data);
    }
    if (!seen.has(saved.active)) throw Error("Missing active view");
    return saved;
  }

  async function connect() {
    const sdk = "https://www.gstatic.com/firebasejs/13.5.1/";
    const [config, appSdk, authSdk, dbSdk] = await Promise.all([
      fetch("/__/firebase/init.json").then((response) => response.json()),
      import(sdk + "firebase-app.js"),
      import(sdk + "firebase-auth.js"),
      import(sdk + "firebase-database.js"),
    ]);
    if (!config.databaseURL) throw Error("Missing Realtime Database URL");
    const app = appSdk.initializeApp(config);
    const auth = authSdk.getAuth(app);
    const db = dbSdk.getDatabase(app);
    login.onclick = async () => {
      login.disabled = true;
      try {
        await authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider());
      } catch (error) {
        status.textContent = "登录未完成，请允许弹窗并重试。" + (error.code || "");
        login.disabled = false;
      }
    };
    logout.onclick = async () => {
      if (pending && !confirm("尚有未同步的日程。退出会丢失未保存的修改，仍要退出吗？")) return;
      pending = false;
      await authSdk.signOut(auth);
    };
    authSdk.onAuthStateChanged(auth, async (user) => {
      if (session && session !== user?.uid) {
        document.body.classList.add("locked");
        document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
        pending = false;
        location.reload();
        return;
      }
      if (!user) {
        $("#identity").textContent = "Schedule 云端日历";
        status.textContent = "登录后查看和管理个人日程";
        login.disabled = false;
        return;
      }
      session = user.uid;
      login.hidden = true;
      logout.hidden = false;
      $("#identity").textContent = user.email || user.displayName;
      status.textContent = "正在读取云端日程…";
      const path = dbSdk.ref(db, "schedules/" + session);
      try {
        const remote = (await dbSdk.get(path)).val();
        if (auth.currentUser?.uid !== session) return;
        if (remote !== null) {
          if (!Number.isSafeInteger(remote.revision)) throw Error("Invalid revision");
          workspace = readWorkspace(remote.payload);
          currentView = workspace.views.find((view) => view.id === workspace.active);
          state = currentView.data;
        }
        let revision = remote?.revision ?? 0;
        let last = remote ? JSON.stringify(workspace) : null;
        let queued = last;
        let saving = false;
        let conflict = false;
        let timer;
        async function flush() {
          if (saving || conflict || auth.currentUser?.uid !== session) return;
          saving = true;
          try {
            while (queued !== last) {
              const payload = queued;
              const result = await dbSdk.runTransaction(path, (old) => {
                // An uncached first transaction callback may receive null.
                // The server checks revision even on that first attempt.
                if (old !== null && old.revision !== revision) return;
                return { revision: revision + 1, payload };
              }, { applyLocally: false });
              if (!result.committed) {
                conflict = true;
                status.textContent = "其他设备已修改。已停止同步，请先导出 JSON，再刷新核对。";
                return;
              }
              revision++;
              last = payload;
            }
            pending = false;
            status.textContent = "已同步至云端";
          } catch {
            status.textContent = "保存失败，请导出 JSON 备份。下次编辑时重试。";
          } finally {
            saving = false;
          }
        }
        status.textContent = "已读取云端日程";
        cloudSave = (payload) => {
          if (conflict) return false;
          if (payload === last && !saving && !pending) return true;
          queued = payload;
          pending = true;
          status.textContent = "正在同步，请勿关闭…";
          clearTimeout(timer);
          timer = setTimeout(flush, 250);
          return true;
        };
        window.addEventListener("beforeunload", (event) => {
          if (pending) {
            event.preventDefault();
            event.returnValue = true;
          }
        });
        document.body.classList.remove("locked");
        startCalendar();
      } catch {
        status.textContent = "无法读取日程。请检查网络或数据库权限后刷新，未覆盖云端数据。";
      }
    });
  }
  connect().catch(() => {
    status.textContent = "Firebase 初始化失败，请检查网站配置和网络后刷新。";
  });
}
