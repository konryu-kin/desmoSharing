(async () => {
    if (document.getElementById("desmos-collab-panel")) {
        alert("すでに共同編集パネルが起動しています。");
        return;
    }

    const isDesmosHost = /(^|\.)desmos\.com$/i.test(location.hostname);
    const is2DPath = /^\/calculator(?:\/|$)/i.test(location.pathname);
    const calc = window.Calc;
    const initialGraph =
        calc && typeof calc.getState === "function"
            ? calc.getState()?.graph
            : null;
    const isNon2DGraph = Boolean(
        initialGraph &&
            (initialGraph.threeDMode ||
                (initialGraph.product && initialGraph.product !== "graphing")),
    );
    if (
        !isDesmosHost ||
        !is2DPath ||
        !calc ||
        typeof calc.getState !== "function" ||
        isNon2DGraph
    ) {
        alert(
            "このツールは Desmos の 2D グラフ計算機（desmos.com/calculator）専用です。3D や幾何学ツールでは使用できません。",
        );
        return;
    }

    const NAME_STORAGE_KEY = "desmoSharing:userName";
    let savedName = "";
    try {
        savedName = localStorage.getItem(NAME_STORAGE_KEY) || "";
    } catch {}
    const defaultName =
        savedName && savedName.trim()
            ? savedName.trim().slice(0, 24)
            : "User_" + Math.floor(Math.random() * 1000);
    const rawName = prompt(
        "共同編集で表示するユーザー名を入力してください:",
        defaultName,
    );
    const myName =
        rawName && rawName.trim()
            ? rawName.trim().slice(0, 24)
            : "匿名ユーザー";
    if (rawName && rawName.trim()) {
        try {
            localStorage.setItem(NAME_STORAGE_KEY, myName);
        } catch {}
    }

    const getUserColor = (name) => {
        let h = 2166136261;
        for (let i = 0; i < name.length; i++) {
            h ^= name.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        h ^= h >>> 16;
        h = Math.imul(h, 0x85ebca6b);
        h ^= h >>> 13;
        h = Math.imul(h, 0xc2b2ae35);
        h ^= h >>> 16;
        const u = h >>> 0;
        const hue = u % 360;
        const sat = 68 + ((u >>> 9) % 18);
        const light = hue >= 45 && hue <= 80 ? 38 : 42 + ((u >>> 14) % 8);
        return `hsl(${hue}, ${sat}%, ${light}%)`;
    };
    const myColor = getUserColor(myName);

    const loadScript = (src) =>
        new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = src;
            s.onload = resolve;
            s.onerror = () => reject(new Error(`Failed to load ${src}`));
            document.head.appendChild(s);
        });

    if (!window.Peer) {
        try {
            await loadScript(
                "https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js",
            );
        } catch {
            await loadScript(
                "https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js",
            );
        }
    }

    const style = document.createElement("style");
    style.id = "desmos-collab-style";
    style.textContent = `
    .collab-user-frame {
      position: absolute;
      top: 1px;
      right: 0;
      bottom: 1px;
      left: 0;
      border: 2px solid transparent;
      border-radius: 3px;
      pointer-events: none;
      z-index: 3;
      box-sizing: border-box;
    }
    .collab-user-badge {
      position: absolute;
      right: 0;
      bottom: 0;
      font-size: 10px;
      line-height: 1.4;
      font-weight: bold;
      color: #fff;
      padding: 1px 6px;
      border-radius: 4px 0 0 0;
      pointer-events: none;
      white-space: nowrap;
      max-width: 160px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #desmos-collab-panel {
      position: fixed;
      top: 54px;
      right: 58px;
      width: 268px;
      max-height: calc(100vh - 68px);
      overflow-y: auto;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(6px);
      border: 1px solid #d0d7de;
      border-radius: 10px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.14);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      color: #24292f;
      z-index: 99999;
      touch-action: manipulation;
    }
    @media (max-width: 450px) {
      #desmos-collab-panel {
        top: calc(52px + env(safe-area-inset-top, 0px));
        left: calc(10px + env(safe-area-inset-left, 0px));
        right: auto;
        bottom: auto;
        width: min(290px, calc(100vw - 20px));
        max-height: calc(100dvh - 70px);
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
      }
      #desmos-collab-panel .collab-input {
        font-size: 16px;
        padding: 6px 8px;
      }
      #desmos-collab-panel .collab-btn,
      #desmos-collab-panel .collab-tab-btn {
        min-height: 32px;
      }
    }
    #desmos-collab-panel.minimized { width: auto; min-width: 150px; max-width: 240px; }
    #desmos-collab-panel.minimized .collab-body { display: none; }
    .collab-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 8px 10px;
      background: #f6f8fa;
      border-bottom: 1px solid #d0d7de;
      font-weight: bold;
      cursor: pointer;
      user-select: none;
    }
    .collab-header-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .collab-header-badge {
      display: none;
      font-size: 10px;
      font-weight: bold;
      color: #fff;
      background: #2f72dc;
      padding: 1px 6px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .collab-header-badge.visible { display: inline-block; }
    .collab-header-badge.danger { background: #cf222e; }
    .collab-body { padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .collab-tabs {
      display: flex;
      background: #eef1f4;
      border-radius: 7px;
      padding: 2px;
      gap: 2px;
    }
    #desmos-collab-panel .collab-tab-btn {
      flex: 1;
      appearance: none;
      -webkit-appearance: none;
      border: none;
      background: transparent;
      color: #57606a !important;
      -webkit-text-fill-color: #57606a;
      font-size: 11px;
      font-weight: bold;
      padding: 5px 6px;
      border-radius: 5px;
      cursor: pointer;
    }
    #desmos-collab-panel .collab-tab-btn.active {
      background: #ffffff;
      color: #24292f !important;
      -webkit-text-fill-color: #24292f;
      box-shadow: 0 1px 2px rgba(0,0,0,0.1);
    }
    .collab-tab-pane {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .collab-tab-pane.hidden { display: none; }
    .collab-members-section {
      border-top: 1px solid #d0d7de;
      padding-top: 8px;
    }
    .collab-host-lost {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      background: #fff8c5;
      border: 1px solid #eed888;
      border-radius: 6px;
      font-size: 11px;
      color: #6b4c00;
    }
    .collab-host-lost.visible { display: flex; }
    .collab-host-lost-msg { font-weight: bold; }
    .collab-row { display: flex; gap: 4px; }
    .collab-input {
      flex: 1; min-width: 0; padding: 5px 7px;
      border: 1px solid #cfd7df; border-radius: 6px; font-size: 11px; background: #fff;
    }
    #desmos-collab-panel .collab-btn,
    #desmos-collab-panel .collab-btn.secondary {
      appearance: none;
      -webkit-appearance: none;
      padding: 5px 9px;
      border: none;
      border-radius: 6px;
      background: #2f72dc;
      color: #ffffff !important;
      -webkit-text-fill-color: #ffffff;
      font-size: 11px;
      font-weight: bold;
      cursor: pointer;
    }
    #desmos-collab-panel .collab-btn:hover { background: #235ab3; }
    #desmos-collab-panel .collab-btn.secondary { background: #57606a; }
    #desmos-collab-panel .collab-btn.secondary:hover { background: #424a53; }
    #desmos-collab-panel .collab-btn.subtle {
      background: #ffffff;
      border: 1px solid #d0d7de;
      color: #57606a !important;
      -webkit-text-fill-color: #57606a;
      font-weight: normal;
    }
    #desmos-collab-panel .collab-btn.subtle:hover {
      background: #eef1f4;
      color: #24292f !important;
      -webkit-text-fill-color: #24292f;
    }
    #desmos-collab-panel .collab-btn.disabled {
      background: #c8cfd6;
      color: #f6f8fa !important;
      -webkit-text-fill-color: #f6f8fa;
      cursor: not-allowed;
    }
    #desmos-collab-panel .collab-btn.disabled:hover {
      background: #c8cfd6;
    }
    .collab-member-name.jumpable {
      cursor: pointer;
    }
    .collab-member-name.jumpable:hover {
      text-decoration: underline;
      color: #2f72dc;
    }
    .collab-leave-row {
      display: none;
      margin-top: 6px;
    }
    .collab-leave-row.visible { display: flex; }
    #desmos-collab-panel .collab-leave-btn {
      width: 100%;
      padding: 4px 8px;
      font-size: 11px;
    }
    .collab-label { font-size: 11px; color: #57606a; margin-bottom: 2px; display: block; }
    .collab-members {
      list-style: none; margin: 0; padding: 0; max-height: 120px; overflow-y: auto;
      display: flex; flex-direction: column; gap: 4px;
    }
    .collab-member-item { display: flex; align-items: center; gap: 6px; font-size: 11px; }
    .collab-member-name {
      flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .collab-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
    #desmos-collab-panel .collab-btn.mini {
      padding: 2px 6px;
      font-size: 10px;
      border-radius: 4px;
      flex-shrink: 0;
    }
    #desmos-collab-panel .collab-btn.danger { background: #cf222e; }
    #desmos-collab-panel .collab-btn.danger:hover { background: #a40e26; }
    .collab-status {
      font-size: 11px;
      color: #9a6700;
      background: #fff8c5;
      border: 1px solid #eed888;
      border-radius: 6px;
      padding: 4px 7px;
      display: none;
    }
    .collab-status.visible { display: block; }
    .collab-status.error {
      color: #cf222e;
      background: #ffebe9;
      border-color: #ffcecb;
    }
    .collab-host-section {
      border-top: 1px solid #d0d7de;
      padding-top: 8px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .collab-host-section.hidden { display: none; }
    .collab-host-title {
      font-size: 11px;
      font-weight: bold;
      color: #24292f;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .collab-checkbox-row {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      cursor: pointer;
      user-select: none;
    }
    .collab-checkbox-row input { margin: 0; cursor: pointer; }
    .collab-history-list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 110px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .collab-history-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 11px;
      padding: 3px 6px;
      background: #f6f8fa;
      border: 1px solid #e1e4e8;
      border-radius: 5px;
    }
    .collab-history-empty { font-size: 11px; color: #57606a; }
  `;
    document.head.appendChild(style);

    const panel = document.createElement("div");
    panel.id = "desmos-collab-panel";
    panel.innerHTML = `
    <div class="collab-header" id="collab-toggle" title="クリックで開閉">
      <span class="collab-header-left">
        <span>desmoSharing</span>
        <span id="collab-header-badge" class="collab-header-badge"></span>
      </span>
      <span id="collab-toggle-icon">−</span>
    </div>
    <div class="collab-body">
      <div class="collab-tabs" role="tablist">
        <button id="collab-tab-join" class="collab-tab-btn active" role="tab" aria-selected="true">参加する</button>
        <button id="collab-tab-invite" class="collab-tab-btn" role="tab" aria-selected="false">招待する</button>
      </div>
      <div id="collab-pane-invite" class="collab-tab-pane hidden">
        <div>
          <span class="collab-label">あなたの接続ID</span>
          <div class="collab-row">
            <input type="text" id="collab-my-id" class="collab-input" value="発行中..." readonly />
            <button id="collab-copy-btn" class="collab-btn">コピー</button>
          </div>
        </div>
        <div class="collab-host-section" id="collab-host-section">
          <div class="collab-host-title">
            <span>ホスト管理</span>
          </div>
          <label class="collab-checkbox-row">
            <input type="checkbox" id="collab-approval-toggle" />
            <span>入室を許可制にする</span>
          </label>
          <div>
            <div class="collab-host-title" style="margin-bottom: 4px; font-weight: normal;">
              <span class="collab-label" style="margin: 0;"><strong style="color: #24292f;">履歴</strong> (2分ごと自動保存)</span>
              <button id="collab-save-history-btn" class="collab-btn subtle mini">今すぐ保存</button>
            </div>
            <ul class="collab-history-list" id="collab-history-list"></ul>
          </div>
        </div>
      </div>
      <div id="collab-pane-join" class="collab-tab-pane">
        <div>
          <span class="collab-label">相手のIDを入力して接続</span>
          <div class="collab-row">
            <input type="text" id="collab-target-id" class="collab-input" placeholder="相手のIDを貼り付け" />
            <button id="collab-connect-btn" class="collab-btn">接続</button>
          </div>
        </div>
        <div id="collab-status" class="collab-status"></div>
      </div>
      <div id="collab-host-lost" class="collab-host-lost">
        <span class="collab-host-lost-msg">ホストからの通信が切断されました</span>
        <button id="collab-become-host-btn" class="collab-btn">自分をホストにする</button>
      </div>
      <div class="collab-members-section">
        <span class="collab-label" id="collab-member-count">参加メンバー (1人)</span>
        <ul class="collab-members" id="collab-member-list"></ul>
        <div id="collab-leave-row" class="collab-leave-row">
          <button id="collab-leave-btn" class="collab-btn subtle collab-leave-btn">部屋から退出する</button>
        </div>
      </div>
    </div>
  `;
    document.body.appendChild(panel);

    const stopPanelEvent = (e) => e.stopPropagation();
    panel.addEventListener("touchstart", stopPanelEvent, { passive: true });
    panel.addEventListener("touchend", stopPanelEvent, { passive: true });
    panel.addEventListener("mousedown", stopPanelEvent);

    const mobileMq = window.matchMedia("(max-width: 450px)");
    const syncMobileViewport = () => {
        if (!mobileMq.matches) {
            panel.style.maxHeight = "";
            return;
        }
        const vh = window.visualViewport
            ? window.visualViewport.height
            : window.innerHeight;
        panel.style.maxHeight = `${Math.max(160, Math.floor(vh - 64))}px`;
    };
    syncMobileViewport();
    if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", syncMobileViewport);
    }
    window.addEventListener("resize", syncMobileViewport);

    document.getElementById("collab-toggle").addEventListener("click", () => {
        panel.classList.toggle("minimized");
        const isMin = panel.classList.contains("minimized");
        document.getElementById("collab-toggle-icon").textContent = isMin
            ? "+"
            : "−";
        if (!isMin && isDisconnectedNotice) {
            isDisconnectedNotice = false;
            updateHeaderBadge();
        }
    });

    const setActiveTab = (mode) => {
        const isInvite = mode === "invite";
        const inviteBtn = document.getElementById("collab-tab-invite");
        const joinBtn = document.getElementById("collab-tab-join");
        const invitePane = document.getElementById("collab-pane-invite");
        const joinPane = document.getElementById("collab-pane-join");
        if (!inviteBtn || !joinBtn || !invitePane || !joinPane) return;
        inviteBtn.classList.toggle("active", isInvite);
        joinBtn.classList.toggle("active", !isInvite);
        inviteBtn.setAttribute("aria-selected", String(isInvite));
        joinBtn.setAttribute("aria-selected", String(!isInvite));
        invitePane.classList.toggle("hidden", !isInvite);
        joinPane.classList.toggle("hidden", isInvite);
    };
    document
        .getElementById("collab-tab-invite")
        .addEventListener("click", () => setActiveTab("invite"));
    document
        .getElementById("collab-tab-join")
        .addEventListener("click", () => setActiveTab("join"));

    document
        .getElementById("collab-copy-btn")
        .addEventListener("click", async () => {
            if (!isHost) return;
            const idInput = document.getElementById("collab-my-id");
            if (!idInput.value || idInput.value === "発行中...") return;
            try {
                await navigator.clipboard.writeText(idInput.value);
            } catch {
                idInput.select();
                document.execCommand("copy");
            }
            const btn = document.getElementById("collab-copy-btn");
            btn.textContent = "完了!";
            setTimeout(() => {
                btn.textContent = "コピー";
            }, 1500);
        });

    const peer = new Peer({
        config: {
            iceServers: [
                { urls: "stun:stun.l.google.com:19302" },
                { urls: "stun:stun1.l.google.com:19302" },
            ],
        },
    });
    const connections = new Map();
    const pendingPeers = new Map();
    const connectTimers = new Map();
    const remoteCursors = new Map();
    const lastSeen = new Map();
    const kickedPeers = new Set();
    const MAX_PENDING_PEERS = 10;
    const HEARTBEAT_INTERVAL_MS = 5000;
    const HEARTBEAT_TIMEOUT_MS = 20000;

    const sanitizeName = (name) => {
        const s = String(name || "").trim().slice(0, 24);
        return s || "匿名";
    };
    let isHost = true;
    let requireApproval = false;
    let isPendingApproval = false;
    let hostPeerId = null;
    let isApplyingRemote = false;

    const HISTORY_INTERVAL_MS = 2 * 60 * 1000;
    const MAX_HISTORY = 30;
    const historyEntries = [];
    let historySeq = 0;
    let historyTimer = null;

    const setStatus = (text, isError = false) => {
        const el = document.getElementById("collab-status");
        if (!el) return;
        if (!text) {
            el.textContent = "";
            el.className = "collab-status";
            return;
        }
        el.textContent = text;
        el.className = isError
            ? "collab-status visible error"
            : "collab-status visible";
    };

    let isHostLostVisible = false;
    let isDisconnectedNotice = false;

    const updateHeaderBadge = () => {
        const badgeEl = document.getElementById("collab-header-badge");
        if (!badgeEl) return;
        if (isHost && pendingPeers.size > 0) {
            badgeEl.textContent = `承認待ち ${pendingPeers.size}`;
            badgeEl.className = "collab-header-badge visible";
            return;
        }
        if ((!isHost && isHostLostVisible) || isDisconnectedNotice) {
            badgeEl.textContent = "切断";
            badgeEl.className = "collab-header-badge visible danger";
            return;
        }
        badgeEl.textContent = "";
        badgeEl.className = "collab-header-badge";
    };

    const syncCopyButtonState = () => {
        const copyBtn = document.getElementById("collab-copy-btn");
        if (!copyBtn) return;
        copyBtn.classList.toggle("disabled", !isHost);
        copyBtn.setAttribute("aria-disabled", String(!isHost));
        copyBtn.title = isHost ? "" : "ホストの ID でしか招待できません";
    };

    const setHostLostVisible = (visible) => {
        isHostLostVisible = Boolean(visible);
        const el = document.getElementById("collab-host-lost");
        if (el) el.classList.toggle("visible", isHostLostVisible);
        updateHeaderBadge();
    };

    const becomeGuest = () => {
        if (!isHost) return;
        isHost = false;
        clearInterval(historyTimer);
        historyTimer = null;
        const hostSection = document.getElementById("collab-host-section");
        if (hostSection) hostSection.classList.add("hidden");
        syncCopyButtonState();
        updateHeaderBadge();
        setActiveTab("join");
    };

    const promoteToHost = () => {
        if (isHost) return;
        for (const [otherId, otherConn] of Array.from(connections.entries())) {
            cleanupPeer(otherId);
            try {
                if (otherConn.open) otherConn.send({ type: "leave" });
                otherConn.close();
            } catch {}
        }
        remoteCursors.clear();
        kickedPeers.clear();
        historyEntries.length = 0;
        isHost = true;
        hostPeerId = null;
        isPendingApproval = false;
        setHostLostVisible(false);
        setStatus("");
        const hostSection = document.getElementById("collab-host-section");
        if (hostSection) hostSection.classList.remove("hidden");
        syncCopyButtonState();
        const approvalToggle = document.getElementById("collab-approval-toggle");
        requireApproval = Boolean(approvalToggle && approvalToggle.checked);
        recordHistory(true);
        clearInterval(historyTimer);
        historyTimer = setInterval(
            () => recordHistory(false),
            HISTORY_INTERVAL_MS,
        );
        setActiveTab("invite");
        renderCursors();
        renderMemberList();
    };
    document
        .getElementById("collab-become-host-btn")
        .addEventListener("click", promoteToHost);

    const leaveRoom = () => {
        if (connections.size === 0 && pendingPeers.size === 0) return;
        const ok = confirm(
            "共同編集から退出しますか？（グラフの内容はそのまま残ります）",
        );
        if (!ok) return;
        hostPeerId = null;
        isPendingApproval = false;
        const allConns = [
            ...connections.values(),
            ...Array.from(pendingPeers.values()).map((e) => e.conn),
        ];
        connections.clear();
        pendingPeers.clear();
        for (const timer of connectTimers.values()) clearTimeout(timer);
        connectTimers.clear();
        remoteCursors.clear();
        lastSeen.clear();
        kickedPeers.clear();
        for (const conn of allConns) {
            try {
                if (conn.open) conn.send({ type: "leave" });
                conn.close();
            } catch {}
        }
        setHostLostVisible(false);
        if (!isHost) {
            isHost = true;
            historyEntries.length = 0;
            const hostSection = document.getElementById("collab-host-section");
            if (hostSection) hostSection.classList.remove("hidden");
            syncCopyButtonState();
            recordHistory(true);
            clearInterval(historyTimer);
            historyTimer = setInterval(
                () => recordHistory(false),
                HISTORY_INTERVAL_MS,
            );
        }
        renderCursors();
        renderMemberList();
        setStatus("退出しました");
        setTimeout(() => {
            const el = document.getElementById("collab-status");
            if (el && el.textContent === "退出しました") setStatus("");
        }, 3000);
    };
    document
        .getElementById("collab-leave-btn")
        .addEventListener("click", leaveRoom);
    syncCopyButtonState();

    document
        .getElementById("collab-approval-toggle")
        .addEventListener("change", (e) => {
            requireApproval = Boolean(e.target.checked);
        });

    const formatTime = (date) =>
        [date.getHours(), date.getMinutes(), date.getSeconds()]
            .map((n) => String(n).padStart(2, "0"))
            .join(":");

    const renderHistoryList = () => {
        const listEl = document.getElementById("collab-history-list");
        if (!listEl) return;
        listEl.innerHTML = "";
        if (historyEntries.length === 0) {
            const li = document.createElement("li");
            li.className = "collab-history-empty";
            li.textContent = "まだ履歴がありません";
            listEl.appendChild(li);
            return;
        }
        for (const entry of historyEntries) {
            const li = document.createElement("li");
            li.className = "collab-history-item";
            const info = document.createElement("span");
            info.textContent = `${entry.timeLabel} (${entry.exprCount}件)`;
            const btn = document.createElement("button");
            btn.className = "collab-btn subtle mini";
            btn.textContent = "復元";
            btn.addEventListener("click", () => restoreHistory(entry.id));
            li.append(info, btn);
            listEl.appendChild(li);
        }
    };

    const recordHistory = (force = false) => {
        if (!isHost) return;
        const state = calc.getState();
        const stateJson = JSON.stringify(state);
        if (
            !force &&
            historyEntries.length > 0 &&
            historyEntries[0].stateJson === stateJson
        ) {
            return;
        }
        historyEntries.unshift({
            id: ++historySeq,
            timeLabel: formatTime(new Date()),
            stateJson,
            exprCount: (state.expressions?.list || []).length,
        });
        if (historyEntries.length > MAX_HISTORY) {
            historyEntries.length = MAX_HISTORY;
        }
        renderHistoryList();
    };

    const restoreHistory = (entryId) => {
        if (!isHost) return;
        const entry = historyEntries.find((item) => item.id === entryId);
        if (!entry) return;
        const ok = confirm(
            `${entry.timeLabel} (${entry.exprCount}件) の状態に巻き戻しますか？\n参加メンバー全員に反映されます。`,
        );
        if (!ok) return;
        const restoredState = sanitizeStateForSend(JSON.parse(entry.stateJson));
        withRemoteApply(() => {
            calc.setState(restoredState, { allowUndo: false });
            ensureDistinctNextItemId();
        });
        broadcast({ type: "restore", state: restoredState });
        setTimeout(renderCursors, 50);
    };

    document
        .getElementById("collab-save-history-btn")
        .addEventListener("click", () => recordHistory(true));

    recordHistory(true);
    historyTimer = setInterval(() => recordHistory(false), HISTORY_INTERVAL_MS);

    const triggerConnect = () => {
        const input = document.getElementById("collab-target-id");
        const targetId = input.value.trim();
        if (!targetId) {
            setStatus("相手のIDを入力してください", true);
            return;
        }
        if (!peer.open) {
            setStatus("接続準備中です。少し待ってからもう一度押してください", true);
            return;
        }
        if (targetId === peer.id) {
            setStatus("自分のIDには接続できません", true);
            return;
        }
        input.blur();
        window.connectToPeer(targetId);
        input.value = "";
    };
    document
        .getElementById("collab-connect-btn")
        .addEventListener("click", triggerConnect);
    document
        .getElementById("collab-target-id")
        .addEventListener("keydown", (e) => {
            if (e.key === "Enter") triggerConnect();
        });

    const resolveCursorTargetExprId = (exprId, list) => {
        if (!exprId) return null;
        const item = list.find((it) => it.id === exprId);
        if (item && item.folderId) {
            const folder = list.find(
                (it) => it.type === "folder" && it.id === item.folderId,
            );
            if (folder && folder.collapsed) {
                return folder.id;
            }
            const directEl = document.querySelector(
                `.dcg-expressionitem[expr-id="${CSS.escape(exprId)}"]`,
            );
            if (!directEl && folder) {
                return folder.id;
            }
        }
        return exprId;
    };

    const jumpToPeerExpr = (peerId) => {
        const info = remoteCursors.get(peerId);
        if (!info || !info.exprId) return;
        const list = calc.getState().expressions?.list || [];
        const targetId = resolveCursorTargetExprId(info.exprId, list);
        if (!targetId) return;
        const domEl = document.querySelector(
            `.dcg-expressionitem[expr-id="${CSS.escape(targetId)}"]`,
        );
        if (domEl && typeof domEl.scrollIntoView === "function") {
            domEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    };

    const appendMemberRow = (
        listEl,
        color,
        text,
        actions = [],
        onClick = null,
    ) => {
        const li = document.createElement("li");
        li.className = "collab-member-item";
        const dot = document.createElement("span");
        dot.className = "collab-dot";
        dot.style.backgroundColor = color;
        const label = document.createElement("span");
        label.className = onClick
            ? "collab-member-name jumpable"
            : "collab-member-name";
        label.textContent = text;
        label.title = onClick ? `${text}（クリックで選択中の行へ移動）` : text;
        if (onClick) label.addEventListener("click", onClick);
        li.append(dot, label, ...actions);
        listEl.appendChild(li);
    };

    const renderMemberList = () => {
        const listEl = document.getElementById("collab-member-list");
        const countEl = document.getElementById("collab-member-count");
        if (!listEl || !countEl) return;

        const memberIds = isHost
            ? Array.from(connections.keys())
            : remoteCursors.size > 0
              ? Array.from(remoteCursors.keys())
              : Array.from(connections.keys());

        const pendingSuffix =
            isHost && pendingPeers.size > 0
                ? ` / 承認待ち ${pendingPeers.size}人`
                : "";
        countEl.textContent = `参加メンバー (${1 + memberIds.length}人${pendingSuffix})`;
        listEl.innerHTML = "";
        appendMemberRow(
            listEl,
            myColor,
            isHost ? `${myName} (自分・ホスト)` : `${myName} (自分)`,
        );

        for (const peerId of memberIds) {
            const info = remoteCursors.get(peerId);
            const baseName = info
                ? info.name
                : `接続中... (${peerId.slice(0, 5)})`;
            const displayName =
                !isHost && (peerId === hostPeerId || info?.isHost)
                    ? `${baseName} (ホスト)`
                    : baseName;
            const actions = [];
            if (isHost) {
                const kickBtn = document.createElement("button");
                kickBtn.className = "collab-btn danger mini";
                kickBtn.textContent = "キック";
                kickBtn.title = `${baseName} をキック`;
                kickBtn.addEventListener("click", () => kickPeer(peerId));
                actions.push(kickBtn);
            }
            const onJump =
                info && info.exprId ? () => jumpToPeerExpr(peerId) : null;
            appendMemberRow(
                listEl,
                info ? info.color : "#8c959f",
                displayName,
                actions,
                onJump,
            );
        }

        if (isHost) {
            for (const [peerId, entry] of pendingPeers.entries()) {
                const displayName =
                    entry.name || `接続中... (${peerId.slice(0, 5)})`;
                const approveBtn = document.createElement("button");
                approveBtn.className = "collab-btn mini";
                approveBtn.textContent = "許可する";
                approveBtn.addEventListener("click", () =>
                    approvePeer(peerId),
                );

                const rejectBtn = document.createElement("button");
                rejectBtn.className = "collab-btn danger mini";
                rejectBtn.textContent = "×";
                rejectBtn.title = "拒否";
                rejectBtn.addEventListener("click", () => rejectPeer(peerId));

                appendMemberRow(
                    listEl,
                    entry.color || "#8c959f",
                    `${displayName} (入室希望)`,
                    [approveBtn, rejectBtn],
                );
            }
        }

        const leaveRow = document.getElementById("collab-leave-row");
        if (leaveRow) {
            leaveRow.classList.toggle(
                "visible",
                connections.size > 0 || pendingPeers.size > 0,
            );
        }
        updateHeaderBadge();
    };
    renderMemberList();

    const myIdBlockStart =
        (100 + Math.floor(Math.random() * 8000)) * 10000;
    let myNextLocalId = myIdBlockStart;

    const getNextItemIdOwner = () => {
        if (typeof calc.controller?.__nextItemId === "number") {
            return calc.controller;
        }
        if (typeof calc.controller?.listModel?.__nextItemId === "number") {
            return calc.controller.listModel;
        }
        return null;
    };

    const ensureDistinctNextItemId = () => {
        const owner = getNextItemIdOwner();
        if (!owner) return;
        const existingIds = new Set(
            (calc.getState().expressions?.list || []).map((it) => String(it.id)),
        );
        while (existingIds.has(String(myNextLocalId))) {
            myNextLocalId++;
        }
        if (
            owner.__nextItemId < myIdBlockStart ||
            owner.__nextItemId >= myIdBlockStart + 10000
        ) {
            owner.__nextItemId = myNextLocalId;
        } else {
            while (existingIds.has(String(owner.__nextItemId))) {
                owner.__nextItemId++;
            }
            myNextLocalId = owner.__nextItemId;
        }
    };

    const bumpNextItemIdIfNeeded = (id) => {
        const owner = getNextItemIdOwner();
        if (!owner) return;
        const num = Number(id);
        if (Number.isFinite(num) && num === owner.__nextItemId) {
            owner.__nextItemId = num + 1;
            if (
                owner.__nextItemId >= myIdBlockStart &&
                owner.__nextItemId < myIdBlockStart + 10000
            ) {
                myNextLocalId = Math.max(myNextLocalId, owner.__nextItemId);
            }
        }
    };

    ensureDistinctNextItemId();

    const stripLocalOnlyProps = (item) => {
        if (!item || typeof item !== "object") return item;
        let copy = item;
        if (
            copy.type === "folder" &&
            Object.prototype.hasOwnProperty.call(copy, "collapsed")
        ) {
            const { collapsed, ...rest } = copy;
            copy = rest;
        }
        if (
            copy.slider &&
            typeof copy.slider === "object" &&
            Object.prototype.hasOwnProperty.call(copy.slider, "isPlaying")
        ) {
            const { isPlaying, ...restSlider } = copy.slider;
            copy = { ...copy, slider: restSlider };
        }
        return copy;
    };

    const sanitizeStateForSend = (state) => {
        if (!state || !state.expressions || !Array.isArray(state.expressions.list)) {
            return state;
        }
        return {
            ...state,
            expressions: {
                ...state.expressions,
                list: state.expressions.list.map((it) => {
                    if (
                        it &&
                        it.slider &&
                        typeof it.slider === "object" &&
                        Object.prototype.hasOwnProperty.call(
                            it.slider,
                            "isPlaying",
                        )
                    ) {
                        const { isPlaying, ...restSlider } = it.slider;
                        return { ...it, slider: restSlider };
                    }
                    return it;
                }),
            },
        };
    };

    const serializeItemForSync = (item) =>
        JSON.stringify(stripLocalOnlyProps(item));

    const preserveLocalOnlyProps = (incoming, existing) => {
        const clean = stripLocalOnlyProps(incoming);
        if (!clean || !existing) return clean;
        let result = clean;
        if (clean.type === "folder" && existing.type === "folder") {
            result = { ...result };
            if (Object.prototype.hasOwnProperty.call(existing, "collapsed")) {
                result.collapsed = existing.collapsed;
            } else {
                delete result.collapsed;
            }
        }
        if (
            existing.slider &&
            typeof existing.slider === "object" &&
            Object.prototype.hasOwnProperty.call(existing.slider, "isPlaying") &&
            result.slider &&
            typeof result.slider === "object"
        ) {
            result = {
                ...result,
                slider: { ...result.slider, isPlaying: existing.slider.isPlaying },
            };
        }
        return result;
    };

    const takeSnapshot = () => {
        const map = new Map();
        const order = [];
        const list = calc.getState().expressions?.list || [];
        for (const item of list) {
            map.set(item.id, serializeItemForSync(item));
            order.push(item.id);
        }
        return { map, order };
    };
    let { map: lastExpressions, order: lastOrder } = takeSnapshot();

    const renderCursors = () => {
        const list = calc.getState().expressions?.list || [];
        const byExpr = new Map();
        for (const info of remoteCursors.values()) {
            if (!info.exprId) continue;
            const targetId = resolveCursorTargetExprId(info.exprId, list);
            if (!targetId) continue;
            if (!byExpr.has(targetId)) byExpr.set(targetId, []);
            byExpr.get(targetId).push(info);
        }

        const activeFrames = new Set();
        for (const [exprId, users] of byExpr.entries()) {
            const domEl = document.querySelector(
                `.dcg-expressionitem[expr-id="${CSS.escape(exprId)}"]`,
            );
            if (!domEl) continue;

            const primary = users[0];
            const label = users.map((u) => u.name).join(", ");
            let frame = domEl.querySelector(":scope > .collab-user-frame");
            if (!frame) {
                frame = document.createElement("div");
                frame.className = "collab-user-frame";
                const badge = document.createElement("div");
                badge.className = "collab-user-badge";
                frame.appendChild(badge);
                domEl.appendChild(frame);
            }
            if (frame.style.borderColor !== primary.color) {
                frame.style.borderColor = primary.color;
            }
            const badge = frame.firstElementChild;
            if (badge) {
                if (badge.style.backgroundColor !== primary.color) {
                    badge.style.backgroundColor = primary.color;
                }
                if (badge.textContent !== label) {
                    badge.textContent = label;
                }
            }
            activeFrames.add(frame);
        }

        document.querySelectorAll(".collab-user-frame").forEach((el) => {
            if (!activeFrames.has(el)) el.remove();
        });
    };

    let renderRaf = null;
    const scheduleRenderCursors = () => {
        if (renderRaf !== null || remoteCursors.size === 0) return;
        renderRaf = requestAnimationFrame(() => {
            renderRaf = null;
            renderCursors();
        });
    };

    const expPanel = document.querySelector(".dcg-exppanel");
    if (expPanel) {
        expPanel.addEventListener("scroll", scheduleRenderCursors, {
            passive: true,
        });
    }

    const broadcast = (payload) => {
        if (isPendingApproval) return;
        for (const conn of connections.values()) {
            if (conn.open) conn.send(payload);
        }
    };

    const broadcastExcept = (excludePeerId, payload) => {
        if (isPendingApproval) return;
        for (const [id, conn] of connections.entries()) {
            if (id !== excludePeerId && conn.open) conn.send(payload);
        }
    };

    const withRemoteApply = (fn) => {
        const prev = isApplyingRemote;
        isApplyingRemote = true;
        try {
            return fn();
        } finally {
            ({ map: lastExpressions, order: lastOrder } = takeSnapshot());
            isApplyingRemote = prev;
        }
    };

    const TYPING_DEFER_MS = 3000;
    let lastLocalInputAt = 0;
    let isComposing = false;
    const queuedDiffs = [];
    let flushTimer = null;

    const isInsideExpPanel = (el) =>
        Boolean(el && typeof el.closest === "function" && el.closest(".dcg-exppanel"));

    const markLocalInput = (e) => {
        if (isApplyingRemote) return;
        const target = e?.target;
        if (target && panel.contains(target)) return;
        if (isInsideExpPanel(target) || isInsideExpPanel(document.activeElement)) {
            lastLocalInputAt = Date.now();
        }
    };
    document.addEventListener("keydown", markLocalInput, true);
    document.addEventListener("input", markLocalInput, true);
    document.addEventListener(
        "compositionstart",
        (e) => {
            if (!panel.contains(e.target)) {
                isComposing = true;
                lastLocalInputAt = Date.now();
            }
        },
        true,
    );
    document.addEventListener(
        "compositionend",
        () => {
            isComposing = false;
            lastLocalInputAt = Date.now();
            if (queuedDiffs.length > 0) scheduleFlushQueuedDiffs(500);
        },
        true,
    );
    if (expPanel) {
        expPanel.addEventListener("focusout", () => {
            if (queuedDiffs.length > 0) {
                setTimeout(() => {
                    if (!isInsideExpPanel(document.activeElement)) {
                        flushQueuedDiffs();
                    }
                }, 80);
            }
        });
    }

    const isInListEditOrStyleMenu = () => {
        try {
            if (typeof calc.controller?.isInEditListMode === "function") {
                if (calc.controller.isInEditListMode()) return true;
            }
            if (
                document.querySelector(".dcg-edit-list-mode, .dcg-options-menu")
            ) {
                return true;
            }
        } catch {}
        return false;
    };

    document.addEventListener(
        "click",
        () => {
            if (queuedDiffs.length > 0) {
                setTimeout(() => {
                    if (queuedDiffs.length > 0 && !isInListEditOrStyleMenu()) {
                        flushQueuedDiffs();
                    }
                }, 80);
            }
        },
        true,
    );

    const isUserActivelyTyping = () => {
        if (isInListEditOrStyleMenu()) return true;
        if (isComposing) return true;
        if (!isInsideExpPanel(document.activeElement)) return false;
        return Date.now() - lastLocalInputAt < TYPING_DEFER_MS;
    };

    const captureFocus = () => {
        const active = document.activeElement;
        if (active && panel.contains(active)) {
            return {
                kind: "panel",
                el: active,
                start:
                    typeof active.selectionStart === "number"
                        ? active.selectionStart
                        : null,
                end:
                    typeof active.selectionEnd === "number"
                        ? active.selectionEnd
                        : null,
            };
        }
        const itemEl =
            active && typeof active.closest === "function"
                ? active.closest(".dcg-expressionitem[expr-id]")
                : null;
        const exprId =
            itemEl?.getAttribute("expr-id") || calc.selectedExpressionId || null;
        if (!exprId) return null;
        const isMath = Boolean(
            active &&
                typeof active.closest === "function" &&
                active.closest(".dcg-mq-editable-field"),
        );
        const isText = Boolean(
            active &&
                !isMath &&
                (active.tagName === "TEXTAREA" || active.tagName === "INPUT"),
        );
        return {
            kind: "expr",
            exprId,
            hadFocus: Boolean(itemEl),
            isMath,
            isText,
            start:
                isText && typeof active.selectionStart === "number"
                    ? active.selectionStart
                    : null,
            end:
                isText && typeof active.selectionEnd === "number"
                    ? active.selectionEnd
                    : null,
        };
    };

    const restoreFocus = (saved) => {
        if (!saved) return;
        requestAnimationFrame(() => {
            if (saved.kind === "panel") {
                if (saved.el && document.contains(saved.el)) {
                    try {
                        saved.el.focus({ preventScroll: true });
                        if (
                            saved.start !== null &&
                            saved.end !== null &&
                            typeof saved.el.setSelectionRange === "function"
                        ) {
                            saved.el.setSelectionRange(saved.start, saved.end);
                        }
                    } catch {}
                }
                return;
            }
            if (saved.kind === "expr" && saved.exprId) {
                const domEl = document.querySelector(
                    `.dcg-expressionitem[expr-id="${CSS.escape(saved.exprId)}"]`,
                );
                if (!domEl) return;
                try {
                    calc.controller?.dispatch?.({
                        type: "set-selected-id",
                        id: saved.exprId,
                    });
                } catch {}
                if (!saved.hadFocus) return;
                if (saved.isText) {
                    const input = Array.from(
                        domEl.querySelectorAll("textarea, input"),
                    ).find((el) => !el.closest(".dcg-mq-textarea"));
                    if (input) {
                        try {
                            input.focus({ preventScroll: true });
                            if (
                                saved.start !== null &&
                                saved.end !== null &&
                                typeof input.setSelectionRange === "function"
                            ) {
                                input.setSelectionRange(saved.start, saved.end);
                            }
                        } catch {}
                    }
                } else if (saved.isMath) {
                    const mqInput =
                        domEl.querySelector(".dcg-mq-textarea textarea") ||
                        domEl.querySelector(".dcg-mq-editable-field");
                    if (mqInput) {
                        try {
                            mqInput.focus({ preventScroll: true });
                        } catch {}
                    }
                }
            }
        });
    };

    const setStatePreservingFocus = (nextState) => {
        const saved = captureFocus();
        calc.setState(nextState, { allowUndo: false });
        restoreFocus(saved);
    };

    const findFolderEndIndex = (list, folderId) => {
        const fIdx = list.findIndex(
            (it) => it.type === "folder" && it.id === folderId,
        );
        if (fIdx === -1) return -1;
        let end = fIdx + 1;
        while (
            end < list.length &&
            list[end].type !== "folder" &&
            list[end].folderId === folderId
        ) {
            end++;
        }
        return end;
    };

    const computeNextList = (initialList, batch) => {
        let list = initialList.slice();
        for (const msg of batch) {
            const upserts = Array.isArray(msg.upserts) ? msg.upserts : [];
            const deletes = Array.isArray(msg.deletes) ? msg.deletes : [];
            const inserts =
                msg.inserts && typeof msg.inserts === "object"
                    ? msg.inserts
                    : null;

            if (deletes.length > 0) {
                const delSet = new Set(deletes);
                list = list.filter((it) => !delSet.has(it.id));
            }

            for (const item of upserts) {
                const existingIdx = list.findIndex((it) => it.id === item.id);
                if (existingIdx !== -1) {
                    list[existingIdx] = preserveLocalOnlyProps(
                        item,
                        list[existingIdx],
                    );
                } else {
                    const clean = preserveLocalOnlyProps(item, null);
                    let insertIdx = list.length;
                    if (
                        inserts &&
                        Object.prototype.hasOwnProperty.call(inserts, clean.id)
                    ) {
                        const afterId = inserts[clean.id];
                        if (afterId === null) {
                            insertIdx = 0;
                        } else if (typeof afterId === "string") {
                            const afterIdx = list.findIndex(
                                (it) => it.id === afterId,
                            );
                            if (afterIdx !== -1) {
                                insertIdx = afterIdx + 1;
                            } else if (clean.folderId) {
                                const fEnd = findFolderEndIndex(
                                    list,
                                    clean.folderId,
                                );
                                if (fEnd !== -1) insertIdx = fEnd;
                            }
                        }
                    } else if (clean.folderId) {
                        const fEnd = findFolderEndIndex(list, clean.folderId);
                        if (fEnd !== -1) insertIdx = fEnd;
                    }
                    list.splice(insertIdx, 0, clean);
                }
            }

            if (Array.isArray(msg.order)) {
                const orderSet = new Set(msg.order);
                const itemMap = new Map(list.map((it) => [it.id, it]));
                const leftoverAnchors = [];
                for (let i = 0; i < list.length; i++) {
                    const it = list[i];
                    if (!orderSet.has(it.id)) {
                        let prevKnownId = null;
                        for (let j = i - 1; j >= 0; j--) {
                            if (orderSet.has(list[j].id)) {
                                prevKnownId = list[j].id;
                                break;
                            }
                        }
                        leftoverAnchors.push({ item: it, prevKnownId });
                    }
                }
                const reordered = [];
                for (const id of msg.order) {
                    if (itemMap.has(id)) {
                        reordered.push(itemMap.get(id));
                        itemMap.delete(id);
                    }
                }
                for (const { item, prevKnownId } of leftoverAnchors) {
                    let insertIdx = reordered.length;
                    if (prevKnownId !== null) {
                        const aIdx = reordered.findIndex(
                            (it) => it.id === prevKnownId,
                        );
                        if (aIdx !== -1) insertIdx = aIdx + 1;
                    } else if (item.folderId) {
                        const fEnd = findFolderEndIndex(
                            reordered,
                            item.folderId,
                        );
                        if (fEnd !== -1) insertIdx = fEnd;
                    }
                    reordered.splice(insertIdx, 0, item);
                }
                list = reordered;
            }
        }
        return list;
    };

    const tryApplyWithoutSetState = (msg) => {
        const upserts = Array.isArray(msg.upserts) ? msg.upserts : [];
        const deletes = Array.isArray(msg.deletes) ? msg.deletes : [];
        const hasOrder = Array.isArray(msg.order);
        const hasInserts =
            msg.inserts &&
            typeof msg.inserts === "object" &&
            Object.keys(msg.inserts).length > 0;
        if (hasOrder || hasInserts) return false;

        const state = calc.getState();
        const list = state.expressions?.list || [];
        const existingMap = new Map(list.map((item) => [item.id, item]));

        const cleanedUpserts = [];
        for (const item of upserts) {
            if (
                !item ||
                item.type !== "expression" ||
                typeof item.latex !== "string" ||
                item.latex.length === 0
            ) {
                return false;
            }
            const prev = existingMap.get(item.id);
            if (!prev) return false;
            if (
                prev.type !== "expression" ||
                (prev.folderId || null) !== (item.folderId || null)
            ) {
                return false;
            }
            cleanedUpserts.push(preserveLocalOnlyProps(item, prev));
        }

        withRemoteApply(() => {
            if (deletes.length > 0) {
                calc.removeExpressions(deletes.map((id) => ({ id })));
            }
            if (cleanedUpserts.length > 0) {
                calc.setExpressions(cleanedUpserts);
            }
        });
        return true;
    };

    const tryApplyWithController = (msg) => {
        if (typeof calc.controller?.dispatch !== "function") return false;

        const upserts = Array.isArray(msg.upserts) ? msg.upserts : [];
        const deletes = Array.isArray(msg.deletes) ? msg.deletes : [];

        const state = calc.getState();
        const initialList = state.expressions?.list || [];
        const initialMap = new Map(initialList.map((item) => [item.id, item]));
        const upsertMap = new Map(upserts.map((item) => [item.id, item]));

        const expectedList = computeNextList(initialList, [msg]);
        if (expectedList.length === 0) return false;

        const mySelectedId = calc.selectedExpressionId || null;

        try {
            return withRemoteApply(() => {
                // 1. Remove deleted items
                for (const id of deletes) {
                    if (initialMap.has(id)) {
                        calc.controller.dispatch({
                            type: "remove-item-by-id",
                            id,
                        });
                    }
                }

                // 2. Insert new items at their target positions, and update existing items in-place
                for (
                    let targetIdx = 0;
                    targetIdx < expectedList.length;
                    targetIdx++
                ) {
                    const exp = expectedList[targetIdx];
                    const curList = calc.getState().expressions?.list || [];
                    const curIdx = curList.findIndex((it) => it.id === exp.id);

                    if (curIdx === -1) {
                        const cloned = JSON.parse(JSON.stringify(exp));
                        calc.controller.dispatch({
                            type: "insert-item-at-index",
                            state: cloned,
                            index: Math.min(targetIdx, curList.length),
                            focus: false,
                            folderId: cloned.folderId || undefined,
                        });
                        bumpNextItemIdIfNeeded(cloned.id);
                    } else if (upsertMap.has(exp.id)) {
                        const curItem = curList[curIdx];
                        const folderChanged =
                            (curItem.folderId || "") !== (exp.folderId || "");
                        if (
                            !folderChanged &&
                            curItem.type === "expression" &&
                            exp.type === "expression" &&
                            typeof exp.latex === "string" &&
                            exp.latex.length > 0
                        ) {
                            calc.setExpressions([exp]);
                        } else if (!folderChanged && curItem.type === exp.type) {
                            if (exp.id !== mySelectedId) {
                                calc.controller.dispatch({
                                    type: "replace-item-at-index",
                                    state: JSON.parse(JSON.stringify(exp)),
                                    index: curIdx,
                                    focus: false,
                                });
                            } else if (
                                exp.type === "expression" &&
                                typeof exp.latex === "string"
                            ) {
                                calc.setExpressions([exp]);
                            }
                        }
                    }
                }

                // 3. Reorder or update folderId for items that moved
                for (
                    let targetIdx = 0;
                    targetIdx < expectedList.length;
                    targetIdx++
                ) {
                    const exp = expectedList[targetIdx];
                    const curList = calc.getState().expressions?.list || [];
                    const curIdx = curList.findIndex((it) => it.id === exp.id);
                    if (curIdx === -1) return false;
                    const curItem = curList[curIdx];
                    const folderChanged =
                        (curItem.folderId || "") !== (exp.folderId || "");
                    if (curIdx !== targetIdx || folderChanged) {
                        if (exp.type === "folder" || exp.id === mySelectedId) {
                            return false;
                        }
                        calc.controller.dispatch({
                            type: "remove-item-by-id",
                            id: exp.id,
                        });
                        const afterRemove =
                            calc.getState().expressions?.list || [];
                        const cloned = JSON.parse(JSON.stringify(exp));
                        calc.controller.dispatch({
                            type: "insert-item-at-index",
                            state: cloned,
                            index: Math.min(targetIdx, afterRemove.length),
                            focus: false,
                            folderId: cloned.folderId || undefined,
                        });
                        bumpNextItemIdIfNeeded(cloned.id);
                    }
                }

                // 4. Verify final list structure matches expectedList
                const finalList = calc.getState().expressions?.list || [];
                if (finalList.length !== expectedList.length) return false;
                for (let i = 0; i < expectedList.length; i++) {
                    const actual = finalList[i];
                    const exp = expectedList[i];
                    if (
                        actual.id !== exp.id ||
                        actual.type !== exp.type ||
                        (actual.folderId || "") !== (exp.folderId || "")
                    ) {
                        return false;
                    }
                }
                return true;
            });
        } catch {
            return false;
        }
    };

    const applyDiffBatchWithSetState = (batch) => {
        withRemoteApply(() => {
            const state = calc.getState();
            const list = state.expressions?.list || [];
            const nextList = computeNextList(list, batch);
            if (!state.expressions) state.expressions = {};
            state.expressions.list = nextList;
            setStatePreservingFocus(state);
            ensureDistinctNextItemId();
        });
    };

    const scheduleFlushQueuedDiffs = (delayMs = TYPING_DEFER_MS) => {
        clearTimeout(flushTimer);
        flushTimer = setTimeout(() => {
            flushTimer = null;
            flushQueuedDiffs();
        }, delayMs);
    };

    const flushQueuedDiffs = () => {
        if (queuedDiffs.length === 0) return;
        if (isUserActivelyTyping()) {
            const remaining =
                isComposing || isInListEditOrStyleMenu()
                    ? 500
                    : Math.max(
                          250,
                          TYPING_DEFER_MS - (Date.now() - lastLocalInputAt),
                      );
            scheduleFlushQueuedDiffs(remaining);
            return;
        }
        const batch = queuedDiffs.splice(0, queuedDiffs.length);
        applyDiffBatchWithSetState(batch);
        setTimeout(renderCursors, 50);
    };

    const handleIncomingDiff = (msg) => {
        if (!isApplyingRemote && diffTimer !== null) {
            flushLocalDiffNow();
        }
        if (
            queuedDiffs.length === 0 &&
            (tryApplyWithoutSetState(msg) || tryApplyWithController(msg))
        ) {
            setTimeout(renderCursors, 50);
            return;
        }
        if (isUserActivelyTyping()) {
            queuedDiffs.push(msg);
            scheduleFlushQueuedDiffs(
                isInListEditOrStyleMenu() ? 500 : TYPING_DEFER_MS,
            );
            return;
        }
        const batch = queuedDiffs.splice(0, queuedDiffs.length);
        batch.push(msg);
        applyDiffBatchWithSetState(batch);
        setTimeout(renderCursors, 50);
    };

    const buildMembersSnapshot = () => {
        const list = [
            {
                peerId: peer.id,
                name: myName,
                color: myColor,
                exprId: calc.selectedExpressionId || null,
                isHost: true,
            },
        ];
        for (const [id] of connections.entries()) {
            const info = remoteCursors.get(id);
            list.push({
                peerId: id,
                name: info ? info.name : `接続中... (${id.slice(0, 5)})`,
                color: info ? info.color : "#8c959f",
                exprId: info ? info.exprId : null,
                isHost: false,
            });
        }
        return list;
    };

    const broadcastMembers = () => {
        if (!isHost) return;
        broadcast({ type: "members", members: buildMembersSnapshot() });
    };

    const applyMembersSnapshot = (members) => {
        if (!Array.isArray(members)) return;
        remoteCursors.clear();
        for (const m of members) {
            if (!m || typeof m.peerId !== "string" || m.peerId === peer.id) {
                continue;
            }
            remoteCursors.set(m.peerId, {
                name: sanitizeName(m.name),
                color: m.color || "#57606a",
                exprId: m.exprId || null,
                isHost: Boolean(m.isHost),
            });
        }
        renderCursors();
        renderMemberList();
    };

    const sendInitToPeer = (conn) => {
        if (!conn.open) return;
        const members = buildMembersSnapshot();
        conn.send({
            type: "init",
            state: sanitizeStateForSend(calc.getState()),
            members,
        });
        broadcastExcept(conn.peer, { type: "members", members });
    };

    const approvePeer = (peerId) => {
        const entry = pendingPeers.get(peerId);
        if (!entry) return;
        pendingPeers.delete(peerId);
        const { conn } = entry;
        connections.set(peerId, conn);
        if (entry.name) {
            remoteCursors.set(peerId, {
                name: entry.name,
                color: entry.color || "#57606a",
                exprId: entry.exprId || null,
                isHost: false,
            });
        }
        sendInitToPeer(conn);
        renderCursors();
        renderMemberList();
    };

    const rejectPeer = (peerId) => {
        const entry = pendingPeers.get(peerId);
        if (!entry) return;
        pendingPeers.delete(peerId);
        const { conn } = entry;
        if (conn.open) {
            try {
                conn.send({ type: "rejected" });
            } catch {}
        }
        setTimeout(() => {
            try {
                conn.close();
            } catch {}
        }, 150);
        renderMemberList();
    };

    const kickPeer = (peerId) => {
        if (!isHost) return;
        const conn = connections.get(peerId);
        if (!conn) return;
        const displayName =
            remoteCursors.get(peerId)?.name || peerId.slice(0, 5);
        const ok = confirm(
            `${displayName} をキック（強制切断）しますか？`,
        );
        if (!ok) return;
        kickedPeers.add(peerId);
        if (conn.open) {
            try {
                conn.send({ type: "kicked" });
            } catch {}
        }
        cleanupPeer(peerId);
        setTimeout(() => {
            try {
                conn.close();
            } catch {}
        }, 150);
    };

    const cleanupPeer = (peerId) => {
        let changed = false;
        let removedApproved = false;
        lastSeen.delete(peerId);
        const timer = connectTimers.get(peerId);
        if (timer) {
            clearTimeout(timer);
            connectTimers.delete(peerId);
        }
        if (pendingPeers.delete(peerId)) changed = true;
        if (connections.delete(peerId)) {
            remoteCursors.delete(peerId);
            renderCursors();
            changed = true;
            removedApproved = true;
        }
        if (peerId === hostPeerId) {
            hostPeerId = null;
            if (!isHost) {
                remoteCursors.clear();
                renderCursors();
                setHostLostVisible(true);
            }
        }
        if (isPendingApproval && connections.size === 0) {
            isPendingApproval = false;
            isDisconnectedNotice = true;
            updateHeaderBadge();
            const statusEl = document.getElementById("collab-status");
            if (statusEl && statusEl.textContent.includes("待っています")) {
                setStatus("ホストとの接続が切れました", true);
            }
        }
        if (changed) {
            renderMemberList();
            if (isHost && removedApproved) {
                broadcastMembers();
            }
        }
    };

    function setupConnection(conn, isInitiator) {
        if (
            conn.peer === peer.id ||
            connections.has(conn.peer) ||
            pendingPeers.has(conn.peer)
        ) {
            if (!isInitiator) {
                try {
                    conn.close();
                } catch {}
            }
            return;
        }

        if (!isHost && !isInitiator) {
            try {
                conn.close();
            } catch {}
            return;
        }

        if (isHost && !isInitiator) {
            if (kickedPeers.has(conn.peer)) {
                conn.on("open", () => {
                    try {
                        conn.send({ type: "kicked" });
                    } catch {}
                    setTimeout(() => {
                        try {
                            conn.close();
                        } catch {}
                    }, 150);
                });
                return;
            }
            if (requireApproval && pendingPeers.size >= MAX_PENDING_PEERS) {
                conn.on("open", () => {
                    try {
                        conn.send({ type: "rejected" });
                    } catch {}
                    setTimeout(() => {
                        try {
                            conn.close();
                        } catch {}
                    }, 150);
                });
                return;
            }
        }

        const needsApproval = isHost && !isInitiator && requireApproval;
        if (needsApproval) {
            pendingPeers.set(conn.peer, {
                conn,
                name: null,
                color: "#8c959f",
                exprId: null,
            });
        } else {
            connections.set(conn.peer, conn);
        }
        renderMemberList();

        if (isInitiator) {
            const timeoutId = setTimeout(() => {
                connectTimers.delete(conn.peer);
                if (!conn.open) {
                    cleanupPeer(conn.peer);
                    try {
                        conn.close();
                    } catch {}
                    setStatus(
                        "接続がタイムアウトしました（IDや通信環境を確認してください）",
                        true,
                    );
                }
            }, 15000);
            connectTimers.set(conn.peer, timeoutId);
        }

        const handleOpen = () => {
            const timer = connectTimers.get(conn.peer);
            if (timer) {
                clearTimeout(timer);
                connectTimers.delete(conn.peer);
            }
            lastSeen.set(conn.peer, Date.now());
            if (pendingPeers.has(conn.peer)) {
                conn.send({ type: "pending" });
                renderMemberList();
                return;
            }
            if (isInitiator && !hostPeerId) {
                setStatus("接続完了・同期を待っています...");
            }
            if (isHost && !isInitiator) {
                sendInitToPeer(conn);
                renderMemberList();
                return;
            }
            conn.send({
                type: "cursor",
                peerId: peer.id,
                name: myName,
                color: myColor,
                exprId: calc.selectedExpressionId || null,
            });
            renderMemberList();
        };
        if (conn.open) {
            handleOpen();
        } else {
            conn.on("open", handleOpen);
        }

        const handleData = (msg) => {
            if (!msg || typeof msg !== "object") return;
            lastSeen.set(conn.peer, Date.now());

            if (msg.type === "ping") return;
            if (msg.type === "leave") {
                cleanupPeer(conn.peer);
                try {
                    conn.close();
                } catch {}
                return;
            }

            if (pendingPeers.has(conn.peer)) {
                if (msg.type === "cursor") {
                    const entry = pendingPeers.get(conn.peer);
                    entry.name = sanitizeName(msg.name);
                    entry.color = msg.color || "#57606a";
                    entry.exprId = msg.exprId || null;
                    renderMemberList();
                }
                return;
            }

            if (msg.type === "pending") {
                isPendingApproval = true;
                setStatus("ホストの入室許可を待っています...");
                return;
            }
            if (msg.type === "rejected") {
                isPendingApproval = false;
                isDisconnectedNotice = true;
                updateHeaderBadge();
                setStatus("ホストに入室を拒否されました", true);
                try {
                    conn.close();
                } catch {}
                return;
            }
            if (msg.type === "kicked") {
                if (isHost || (hostPeerId && conn.peer !== hostPeerId)) return;
                isPendingApproval = false;
                hostPeerId = null;
                remoteCursors.clear();
                renderCursors();
                setHostLostVisible(false);
                isDisconnectedNotice = true;
                updateHeaderBadge();
                setActiveTab("join");
                setStatus("ホストによって退出（キック）されました", true);
                for (const [otherId, otherConn] of Array.from(
                    connections.entries(),
                )) {
                    cleanupPeer(otherId);
                    try {
                        otherConn.close();
                    } catch {}
                }
                return;
            }
            if (msg.type === "members") {
                if (isHost || !hostPeerId || conn.peer !== hostPeerId) return;
                applyMembersSnapshot(msg.members);
                return;
            }
            if (msg.type === "cursor") {
                if (isHost) {
                    const info = {
                        name: sanitizeName(msg.name),
                        color: msg.color || "#57606a",
                        exprId: msg.exprId || null,
                        isHost: false,
                    };
                    remoteCursors.set(conn.peer, info);
                    broadcastExcept(conn.peer, {
                        type: "cursor",
                        peerId: conn.peer,
                        name: info.name,
                        color: info.color,
                        exprId: info.exprId,
                    });
                    renderCursors();
                    renderMemberList();
                } else {
                    if (hostPeerId && conn.peer !== hostPeerId) return;
                    const targetId =
                        typeof msg.peerId === "string" ? msg.peerId : conn.peer;
                    if (targetId === peer.id) return;
                    const prev = remoteCursors.get(targetId);
                    remoteCursors.set(targetId, {
                        name: sanitizeName(msg.name),
                        color: msg.color || "#57606a",
                        exprId: msg.exprId || null,
                        isHost: prev
                            ? prev.isHost
                            : targetId === hostPeerId,
                    });
                    renderCursors();
                    renderMemberList();
                }
                return;
            }

            if (msg.type === "init" && msg.state) {
                if (isHost || hostPeerId) return;
                queuedDiffs.length = 0;
                clearTimeout(flushTimer);
                isPendingApproval = false;
                hostPeerId = conn.peer;
                setHostLostVisible(false);
                setStatus("");
                withRemoteApply(() => {
                    calc.setState(sanitizeStateForSend(msg.state), {
                        allowUndo: false,
                    });
                    ensureDistinctNextItemId();
                });
                if (Array.isArray(msg.members)) {
                    applyMembersSnapshot(msg.members);
                } else {
                    renderMemberList();
                }
                setTimeout(renderCursors, 50);
            } else if (msg.type === "restore" && msg.state) {
                if (isHost || !hostPeerId || conn.peer !== hostPeerId) return;
                queuedDiffs.length = 0;
                clearTimeout(flushTimer);
                withRemoteApply(() => {
                    setStatePreservingFocus(sanitizeStateForSend(msg.state));
                    ensureDistinctNextItemId();
                });
                renderMemberList();
                setTimeout(renderCursors, 50);
            } else if (msg.type === "diff") {
                if (isPendingApproval) return;
                if (!isHost && (!hostPeerId || conn.peer !== hostPeerId)) return;
                const sanitizedInserts =
                    msg.inserts && typeof msg.inserts === "object"
                        ? Object.fromEntries(
                              Object.entries(msg.inserts).filter(
                                  ([k, v]) =>
                                      typeof k === "string" &&
                                      (v === null || typeof v === "string"),
                              ),
                          )
                        : null;
                const sanitizedMsg = {
                    upserts: Array.isArray(msg.upserts)
                        ? msg.upserts.filter(
                              (it) =>
                                  it &&
                                  typeof it === "object" &&
                                  typeof it.id === "string",
                          )
                        : [],
                    deletes: Array.isArray(msg.deletes)
                        ? msg.deletes.filter((id) => typeof id === "string")
                        : [],
                    inserts: sanitizedInserts,
                    order: Array.isArray(msg.order)
                        ? msg.order.filter((id) => typeof id === "string")
                        : null,
                };
                handleIncomingDiff(sanitizedMsg);
                if (isHost) {
                    broadcastExcept(conn.peer, {
                        type: "diff",
                        ...sanitizedMsg,
                    });
                }
            }
        };
        conn.on("data", handleData);

        const cleanup = () => {
            if (connections.get(conn.peer) === conn || pendingPeers.get(conn.peer)?.conn === conn) {
                cleanupPeer(conn.peer);
            }
        };
        conn.on("close", cleanup);
        conn.on("error", cleanup);
        if (
            conn.peerConnection &&
            typeof conn.peerConnection.addEventListener === "function"
        ) {
            conn.peerConnection.addEventListener(
                "iceconnectionstatechange",
                () => {
                    const st = conn.peerConnection?.iceConnectionState;
                    if (st === "failed" || st === "closed") {
                        cleanup();
                        try {
                            conn.close();
                        } catch {}
                    }
                },
            );
        }
    }

    const runHeartbeatCheck = () => {
        const now = Date.now();
        const targets = [
            ...Array.from(connections.entries()),
            ...Array.from(pendingPeers.entries()).map(([id, entry]) => [
                id,
                entry.conn,
            ]),
        ];
        for (const [peerId, conn] of targets) {
            const iceState = conn.peerConnection?.iceConnectionState;
            if (iceState === "failed" || iceState === "closed") {
                cleanupPeer(peerId);
                try {
                    conn.close();
                } catch {}
                continue;
            }
            const seen = lastSeen.get(peerId);
            if (seen && now - seen > HEARTBEAT_TIMEOUT_MS) {
                cleanupPeer(peerId);
                try {
                    conn.close();
                } catch {}
                continue;
            }
            if (conn.open) {
                try {
                    conn.send({ type: "ping" });
                } catch {}
            }
        }
    };
    setInterval(runHeartbeatCheck, HEARTBEAT_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
            runHeartbeatCheck();
        }
    });

    window.addEventListener("offline", () => {
        if (connections.size > 0 || pendingPeers.size > 0 || hostPeerId) {
            isDisconnectedNotice = true;
            updateHeaderBadge();
            setStatus("ネットワークがオフラインになりました", true);
        }
    });

    let hasSentLeave = false;
    const sendLeave = () => {
        if (hasSentLeave) return;
        hasSentLeave = true;
        const allConns = [
            ...connections.values(),
            ...Array.from(pendingPeers.values()).map((e) => e.conn),
        ];
        for (const conn of allConns) {
            try {
                if (conn.open) conn.send({ type: "leave" });
                conn.close();
            } catch {}
        }
        try {
            peer.destroy();
        } catch {}
    };
    window.addEventListener("pagehide", sendLeave);
    window.addEventListener("beforeunload", sendLeave);

    peer.on("open", (id) => {
        const idInput = document.getElementById("collab-my-id");
        if (idInput) idInput.value = id;
    });
    peer.on("disconnected", () => {
        if (!peer.destroyed) {
            try {
                peer.reconnect();
            } catch {}
        }
    });
    peer.on("close", () => {
        if (connections.size > 0 || pendingPeers.size > 0 || hostPeerId) {
            isDisconnectedNotice = true;
            updateHeaderBadge();
            setStatus("通信サーバーとの接続が切れました", true);
        }
    });
    peer.on("error", (err) => {
        for (const [peerId, conn] of Array.from(connections.entries())) {
            if (!conn.open) {
                cleanupPeer(peerId);
                try {
                    conn.close();
                } catch {}
            }
        }
        const reason = err?.type || err?.message || "unknown";
        setStatus(`通信エラー (${reason})`, true);
    });
    peer.on("connection", (conn) => setupConnection(conn, false));

    window.connectToPeer = (targetId) => {
        if (
            !targetId ||
            targetId === peer.id ||
            connections.has(targetId) ||
            pendingPeers.has(targetId)
        ) {
            return;
        }
        if (isHost && connections.size === 0 && pendingPeers.size === 0) {
            becomeGuest();
        }
        isDisconnectedNotice = false;
        setHostLostVisible(false);
        setStatus("接続中...");
        setupConnection(peer.connect(targetId), true);
    };

    let diffTimer = null;
    const flushLocalDiffNow = () => {
        clearTimeout(diffTimer);
        diffTimer = null;
        if (isApplyingRemote || isPendingApproval) return;
        const currentList = calc.getState().expressions?.list || [];
        const currentMap = new Map();
        const currentOrder = [];
        const upserts = [];
        const deletes = [];
        const inserts = {};
        let hasInserts = false;

        for (let i = 0; i < currentList.length; i++) {
            const item = currentList[i];
            const serialized = serializeItemForSync(item);
            currentMap.set(item.id, serialized);
            currentOrder.push(item.id);
            if (!lastExpressions.has(item.id)) {
                upserts.push(stripLocalOnlyProps(item));
                inserts[item.id] = i > 0 ? currentList[i - 1].id : null;
                hasInserts = true;
            } else if (lastExpressions.get(item.id) !== serialized) {
                upserts.push(stripLocalOnlyProps(item));
            }
        }
        for (const oldId of lastExpressions.keys()) {
            if (!currentMap.has(oldId)) deletes.push(oldId);
        }
        const prevCommon = lastOrder.filter((id) => currentMap.has(id));
        const curCommon = currentOrder.filter((id) => lastExpressions.has(id));
        const reordered =
            prevCommon.length !== curCommon.length ||
            prevCommon.some((id, idx) => id !== curCommon[idx]);

        lastExpressions = currentMap;
        lastOrder = currentOrder;

        if (upserts.length > 0 || deletes.length > 0 || reordered) {
            broadcast({
                type: "diff",
                upserts,
                deletes,
                inserts: hasInserts ? inserts : null,
                order: reordered ? currentOrder : null,
            });
        }
    };

    const scheduleDiff = () => {
        if (isApplyingRemote || isPendingApproval) return;
        clearTimeout(diffTimer);
        diffTimer = setTimeout(flushLocalDiffNow, 250);
    };

    let lastSelectedId = calc.selectedExpressionId || null;
    const checkSelection = () => {
        const currentSelected = calc.selectedExpressionId || null;
        if (currentSelected !== lastSelectedId) {
            lastSelectedId = currentSelected;
            broadcast({
                type: "cursor",
                peerId: peer.id,
                name: myName,
                color: myColor,
                exprId: currentSelected,
            });
            scheduleDiff();
        }
    };
    calc.observe("selectedExpressionId", checkSelection);

    calc.observeEvent("change", () => {
        if (!isApplyingRemote) {
            lastLocalInputAt = Date.now();
        }
        checkSelection();
        scheduleRenderCursors();
        scheduleDiff();
    });
})();
