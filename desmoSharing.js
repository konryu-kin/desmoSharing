(async () => {
    if (document.getElementById("desmos-collab-panel")) {
        alert("すでに共同編集パネルが起動しています。");
        return;
    }

    const calc = window.Calc;
    if (!calc || typeof calc.getState !== "function") {
        alert(
            "DesmosのCalcインスタンスが見つかりません。グラフ画面で実行してください。",
        );
        return;
    }

    const rawName = prompt(
        "共同編集で表示するユーザー名を入力してください:",
        "User_" + Math.floor(Math.random() * 1000),
    );
    const myName =
        rawName && rawName.trim()
            ? rawName.trim().slice(0, 24)
            : "匿名ユーザー";

    const getUserColor = (name) => {
        let hash = 0;
        for (let i = 0; i < name.length; i++)
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        return `hsl(${Math.abs(hash) % 360}, 75%, 45%)`;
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
      bottom: 14px;
      right: 14px;
      width: 248px;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(6px);
      border: 1px solid #d0d7de;
      border-radius: 10px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.14);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      color: #24292f;
      z-index: 99999;
      overflow: hidden;
    }
    #desmos-collab-panel.minimized { width: 150px; }
    #desmos-collab-panel.minimized .collab-body { display: none; }
    .collab-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      background: #f6f8fa;
      border-bottom: 1px solid #d0d7de;
      font-weight: bold;
      cursor: pointer;
      user-select: none;
    }
    .collab-body { padding: 10px; display: flex; flex-direction: column; gap: 8px; }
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
    .collab-label { font-size: 11px; color: #57606a; margin-bottom: 2px; display: block; }
    .collab-members {
      list-style: none; margin: 0; padding: 0; max-height: 120px; overflow-y: auto;
      display: flex; flex-direction: column; gap: 4px;
    }
    .collab-member-item { display: flex; align-items: center; gap: 6px; font-size: 11px; }
    .collab-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
  `;
    document.head.appendChild(style);

    const panel = document.createElement("div");
    panel.id = "desmos-collab-panel";
    panel.innerHTML = `
    <div class="collab-header" id="collab-toggle" title="クリックで開閉">
      <span>desmoSharing</span>
      <span id="collab-toggle-icon">−</span>
    </div>
    <div class="collab-body">
      <div>
        <span class="collab-label">あなたの接続ID</span>
        <div class="collab-row">
          <input type="text" id="collab-my-id" class="collab-input" value="発行中..." readonly />
          <button id="collab-copy-btn" class="collab-btn secondary">コピー</button>
        </div>
      </div>
      <div>
        <span class="collab-label">相手のIDを入力して接続</span>
        <div class="collab-row">
          <input type="text" id="collab-target-id" class="collab-input" placeholder="相手のIDを貼り付け" />
          <button id="collab-connect-btn" class="collab-btn">接続</button>
        </div>
      </div>
      <div>
        <span class="collab-label" id="collab-member-count">参加メンバー (1人)</span>
        <ul class="collab-members" id="collab-member-list"></ul>
      </div>
    </div>
  `;
    document.body.appendChild(panel);

    document.getElementById("collab-toggle").addEventListener("click", () => {
        panel.classList.toggle("minimized");
        document.getElementById("collab-toggle-icon").textContent =
            panel.classList.contains("minimized") ? "+" : "−";
    });

    document
        .getElementById("collab-copy-btn")
        .addEventListener("click", async () => {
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

    const peer = new Peer();
    const connections = new Map();
    const remoteCursors = new Map();
    let isApplyingRemote = false;
    let remoteReleaseTimer = null;

    const triggerConnect = () => {
        const input = document.getElementById("collab-target-id");
        const targetId = input.value.trim();
        if (targetId) {
            window.connectToPeer(targetId);
            input.value = "";
        }
    };
    document
        .getElementById("collab-connect-btn")
        .addEventListener("click", triggerConnect);
    document
        .getElementById("collab-target-id")
        .addEventListener("keydown", (e) => {
            if (e.key === "Enter") triggerConnect();
        });

    const appendMemberRow = (listEl, color, text) => {
        const li = document.createElement("li");
        li.className = "collab-member-item";
        const dot = document.createElement("span");
        dot.className = "collab-dot";
        dot.style.background = color;
        const label = document.createElement("span");
        label.textContent = text;
        li.append(dot, label);
        listEl.appendChild(li);
    };

    const renderMemberList = () => {
        const listEl = document.getElementById("collab-member-list");
        const countEl = document.getElementById("collab-member-count");
        if (!listEl || !countEl) return;

        countEl.textContent = `参加メンバー (${1 + connections.size}人)`;
        listEl.innerHTML = "";
        appendMemberRow(listEl, myColor, `${myName} (自分)`);

        for (const [peerId] of connections.entries()) {
            const info = remoteCursors.get(peerId);
            appendMemberRow(
                listEl,
                info ? info.color : "#8c959f",
                info ? info.name : `接続中... (${peerId.slice(0, 5)})`,
            );
        }
    };
    renderMemberList();

    const takeSnapshot = () => {
        const map = new Map();
        const order = [];
        const list = calc.getState().expressions?.list || [];
        for (const item of list) {
            map.set(item.id, JSON.stringify(item));
            order.push(item.id);
        }
        return { map, order };
    };
    let { map: lastExpressions, order: lastOrder } = takeSnapshot();

    const renderCursors = () => {
        const byExpr = new Map();
        for (const info of remoteCursors.values()) {
            if (!info.exprId) continue;
            if (!byExpr.has(info.exprId)) byExpr.set(info.exprId, []);
            byExpr.get(info.exprId).push(info);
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
        for (const conn of connections.values()) {
            if (conn.open) conn.send(payload);
        }
    };

    const markRemoteApply = () => {
        isApplyingRemote = true;
        clearTimeout(remoteReleaseTimer);
        remoteReleaseTimer = setTimeout(() => {
            ({ map: lastExpressions, order: lastOrder } = takeSnapshot());
            isApplyingRemote = false;
        }, 350);
    };

    const applyDiff = (msg) => {
        const upserts = Array.isArray(msg.upserts) ? msg.upserts : [];
        const deletes = Array.isArray(msg.deletes) ? msg.deletes : [];
        const hasOrder = Array.isArray(msg.order);

        const state = calc.getState();
        const list = state.expressions?.list || [];
        const existingMap = new Map(list.map((item) => [item.id, item]));

        const canUseSetExpressions =
            !hasOrder &&
            deletes.length === 0 &&
            upserts.length > 0 &&
            upserts.every((item) => {
                const prev = existingMap.get(item.id);
                return (
                    prev &&
                    prev.type === "expression" &&
                    item.type === "expression" &&
                    (prev.folderId || null) === (item.folderId || null) &&
                    typeof item.latex === "string" &&
                    item.latex.length > 0
                );
            });

        if (canUseSetExpressions) {
            calc.setExpressions(upserts);
            return;
        }

        const itemMap = new Map(list.map((item) => [item.id, item]));
        for (const id of deletes) itemMap.delete(id);
        for (const item of upserts) itemMap.set(item.id, item);

        const baseOrder = hasOrder ? msg.order : list.map((item) => item.id);
        const nextList = [];
        for (const id of baseOrder) {
            if (itemMap.has(id)) {
                nextList.push(itemMap.get(id));
                itemMap.delete(id);
            }
        }
        for (const leftover of itemMap.values()) nextList.push(leftover);

        if (!state.expressions) state.expressions = {};
        state.expressions.list = nextList;
        calc.setState(state, { allowUndo: false });
    };

    function setupConnection(conn, isInitiator) {
        if (connections.has(conn.peer) || conn.peer === peer.id) return;
        connections.set(conn.peer, conn);
        renderMemberList();

        conn.on("open", () => {
            conn.send({
                type: "cursor",
                name: myName,
                color: myColor,
                exprId: calc.selectedExpressionId || null,
            });
            if (!isInitiator) {
                conn.send({
                    type: "init",
                    state: calc.getState(),
                    peers: Array.from(connections.keys()).filter(
                        (id) => id !== conn.peer,
                    ),
                });
            }
            renderMemberList();
        });

        conn.on("data", (msg) => {
            if (!msg || typeof msg !== "object") return;
            if (msg.type === "cursor") {
                remoteCursors.set(conn.peer, {
                    name: String(msg.name || "匿名"),
                    color: msg.color || "#57606a",
                    exprId: msg.exprId || null,
                });
                renderCursors();
                renderMemberList();
                return;
            }

            markRemoteApply();
            if (msg.type === "init" && msg.state) {
                calc.setState(msg.state, { allowUndo: false });
                (msg.peers || []).forEach((otherId) => {
                    if (
                        !connections.has(otherId) &&
                        otherId !== peer.id &&
                        peer.id < otherId
                    ) {
                        window.connectToPeer(otherId);
                    }
                });
                setTimeout(renderCursors, 50);
            } else if (msg.type === "diff") {
                applyDiff(msg);
                setTimeout(renderCursors, 50);
            }
        });

        const cleanup = () => {
            if (connections.delete(conn.peer)) {
                remoteCursors.delete(conn.peer);
                renderCursors();
                renderMemberList();
            }
        };
        conn.on("close", cleanup);
        conn.on("error", cleanup);
    }

    peer.on("open", (id) => {
        const idInput = document.getElementById("collab-my-id");
        if (idInput) idInput.value = id;
    });
    peer.on("connection", (conn) => setupConnection(conn, false));

    window.connectToPeer = (targetId) => {
        if (!targetId || targetId === peer.id || connections.has(targetId))
            return;
        setupConnection(peer.connect(targetId), true);
    };

    let diffTimer = null;
    const scheduleDiff = () => {
        if (isApplyingRemote) return;
        clearTimeout(diffTimer);
        diffTimer = setTimeout(() => {
            if (isApplyingRemote) return;
            const currentList = calc.getState().expressions?.list || [];
            const currentMap = new Map();
            const currentOrder = [];
            const upserts = [];
            const deletes = [];

            for (const item of currentList) {
                const serialized = JSON.stringify(item);
                currentMap.set(item.id, serialized);
                currentOrder.push(item.id);
                if (lastExpressions.get(item.id) !== serialized)
                    upserts.push(item);
            }
            for (const oldId of lastExpressions.keys()) {
                if (!currentMap.has(oldId)) deletes.push(oldId);
            }
            const orderChanged =
                currentOrder.length !== lastOrder.length ||
                currentOrder.some((id, idx) => id !== lastOrder[idx]);

            lastExpressions = currentMap;
            lastOrder = currentOrder;

            if (upserts.length > 0 || deletes.length > 0 || orderChanged) {
                broadcast({
                    type: "diff",
                    upserts,
                    deletes,
                    order: orderChanged ? currentOrder : null,
                });
            }
        }, 250);
    };

    let lastSelectedId = calc.selectedExpressionId || null;
    const checkSelection = () => {
        const currentSelected = calc.selectedExpressionId || null;
        if (currentSelected !== lastSelectedId) {
            lastSelectedId = currentSelected;
            broadcast({
                type: "cursor",
                name: myName,
                color: myColor,
                exprId: currentSelected,
            });
            scheduleDiff();
        }
    };
    calc.observe("selectedExpressionId", checkSelection);

    calc.observeEvent("change", () => {
        checkSelection();
        scheduleRenderCursors();
        scheduleDiff();
    });
})();
