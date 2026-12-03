(function attachHud(namespace) {
  const COMPASS_POINTS = [
    { label: "N", angle: 0, cardinal: true, north: true },
    { label: "NE", angle: Math.PI * 0.25, cardinal: false },
    { label: "E", angle: Math.PI * 0.5, cardinal: true },
    { label: "SE", angle: Math.PI * 0.75, cardinal: false },
    { label: "S", angle: Math.PI, cardinal: true },
    { label: "SW", angle: -Math.PI * 0.75, cardinal: false },
    { label: "W", angle: -Math.PI * 0.5, cardinal: true },
    { label: "NW", angle: -Math.PI * 0.25, cardinal: false },
  ];

  const MODE_LABELS = {
    onFoot: "On Foot",
    boat: "Sailing Longship",
    fishing: "Fishing",
    smithing: "At the Anvil",
    combat: "Arena Combat",
    menu: "In Menu",
    cutscene: "Saga Moment",
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function normalizeAngle(rad) {
    let a = rad;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function escapeHtml(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPromptWithKeycaps(text) {
    const safe = escapeHtml(text);
    return safe.replace(/\[([A-Za-z0-9\-+\/\s]{1,10})\]/g, '<span class="keycap">$1</span>');
  }

  function setBar(fillEl, valueEl, value) {
    if (!fillEl || !valueEl) {
      return;
    }
    const safe = clamp(Math.round(Number(value) || 0), 0, 100);
    fillEl.style.width = `${safe}%`;
    valueEl.textContent = String(safe);
  }

  class HUD {
    constructor() {
      // Vitals & Identity
      this.rankLabel = document.querySelector("#rank-label");
      this.roleLabel = document.querySelector("#role-label");
      this.reputationValue = document.querySelector("#reputation-value");

      this.healthRow = document.querySelector("#stat-row-health");
      this.hungerRow = document.querySelector("#stat-row-hunger");
      this.staminaRow = document.querySelector("#stat-row-stamina");
      this.warmthRow = document.querySelector("#stat-row-warmth");

      this.healthFill = document.querySelector("#health-fill");
      this.healthValue = document.querySelector("#health-value");
      this.hungerFill = document.querySelector("#hunger-fill");
      this.hungerValue = document.querySelector("#hunger-value");
      this.staminaFill = document.querySelector("#stamina-fill");
      this.staminaValue = document.querySelector("#stamina-value");
      this.warmthFill = document.querySelector("#warmth-fill");
      this.warmthValue = document.querySelector("#warmth-value");

      // Inventory
      this.inventoryEls = {
        fish: document.querySelector("#inv-fish"),
        wood: document.querySelector("#inv-wood"),
        stone: document.querySelector("#inv-stone"),
        wool: document.querySelector("#inv-wool"),
        berries: document.querySelector("#inv-berries"),
        bread: document.querySelector("#inv-bread"),
        meal: document.querySelector("#inv-meal"),
        hooks: document.querySelector("#inv-hooks"),
        tools: document.querySelector("#inv-tools"),
        repairParts: document.querySelector("#inv-repair"),
        tradeGoods: document.querySelector("#inv-goods"),
        silver: document.querySelector("#inv-silver"),
      };

      // Gear badges
      this.gearBadgeEls = {
        woolCloak: document.querySelector('[data-gear="woolCloak"]'),
        ironAxe: document.querySelector('[data-gear="ironAxe"]'),
        sturdySail: document.querySelector('[data-gear="sturdySail"]'),
        warriorBlade: document.querySelector('[data-gear="warriorBlade"]'),
      };

      // Compass & World meta
      this.compassTape = document.querySelector("#compass-tape");
      this.compassMarker = document.querySelector("#compass-marker");
      this.compassObjective = document.querySelector("#compass-objective");
      this.dayLabel = document.querySelector("#day-label");
      this.clockLabel = document.querySelector("#clock-label");
      this.weatherLabel = document.querySelector("#weather-label");
      this.locationLabel = document.querySelector("#location-label");
      this.stateLabel = document.querySelector("#state-label");

      // Quests & Compact Level Tracker
      this.sagaChapterBadge = document.querySelector("#saga-chapter-badge");
      this.sagaChapterTitle = document.querySelector("#saga-chapter-title");
      this.sagaTaskList = document.querySelector("#saga-task-list");
      this.dailyQuestList = document.querySelector("#daily-quest-list");
      this.hudLevelTracker = document.querySelector("#hud-level-tracker");
      this.hudLevelText = document.querySelector("#hud-level-text");
      this.hudLevelPct = document.querySelector("#hud-level-pct");
      this.hudLevelFill = document.querySelector("#hud-level-fill");
      this.sideQuestSection = document.querySelector("#side-quest-section");
      this.sideQuestList = document.querySelector("#side-quest-list");
      this.hintSaga = document.querySelector("#hint-saga");
      this.hintMute = document.querySelector("#hint-mute");

      // Minigame bar
      this.minigameBar = document.querySelector("#minigame-bar");
      this.minigameTitle = document.querySelector("#minigame-title");
      this.minigameHits = document.querySelector("#minigame-hits");
      this.minigameZone = document.querySelector("#minigame-zone");
      this.minigameNeedle = document.querySelector("#minigame-needle");
      this.minigamePrompt = document.querySelector("#minigame-prompt");

      // Work menu
      this.menuRoot = document.querySelector("#work-menu");
      this.menuTitle = document.querySelector("#menu-title");
      this.menuSubtitle = document.querySelector("#menu-subtitle");
      this.menuOptions = document.querySelector("#menu-options");
      this.menuFooter = document.querySelector("#menu-footer");
      this.menuCloseBtn = document.querySelector("#menu-close-btn");

      // Bottom feedback & prompt
      this.statusMessage = document.querySelector("#status-message");
      this.interactionLabel = document.querySelector("#interaction-label");

      // Overlays & Toasts
      this.frostOverlay = document.querySelector("#frost-overlay");
      this.warmthOverlay = document.querySelector("#warmth-overlay");
      this.sleepOverlay = document.querySelector("#sleep-overlay");
      this.sleepOverlayText = document.querySelector("#sleep-overlay-text");
      this.cutsceneOverlay = document.querySelector("#cutscene-overlay");
      this.cutsceneTitle = document.querySelector("#cutscene-title");
      this.cutsceneCaption = document.querySelector("#cutscene-caption");
      this.toastContainer = document.querySelector("#toast-container");

      // Modals
      this.mapModal = document.querySelector("#map-modal");
      this.mapCanvas = document.querySelector("#map-canvas");
      this.mapCloseBtn = document.querySelector("#map-close-btn");
      this.sagaModal = document.querySelector("#saga-modal");
      this.sagaCloseBtn = document.querySelector("#saga-close-btn");
      this.sagaTabBody = document.querySelector("#saga-tab-body");
      this.sagaTabBtns = Array.from(document.querySelectorAll("[data-saga-tab]"));
      this.sagaTabPanes = {
        progress: document.querySelector("#saga-tab-progress"),
        jarl: document.querySelector("#saga-tab-jarl"),
        chronicle: document.querySelector("#saga-tab-chronicle"),
      };
      this.pauseModal = document.querySelector("#pause-modal");
      this.pauseSagaBtn = document.querySelector("#pause-saga-btn");
      this.pauseAudioBtn = document.querySelector("#pause-audio-btn");
      this.victoryModal = document.querySelector("#victory-modal");
      this.victoryContinueBtn = document.querySelector("#victory-continue-btn");

      // Internal state caches
      this._onSelectOption = null;
      this._onCloseMenu = null;
      this._onCloseMap = null;
      this._onCloseSaga = null;
      this._onBuildHouse = null;
      this._onResolveDispute = null;
      this._onOpenSaga = null;
      this._activeSagaTab = "progress";
      this._lastMenuSignature = "";
      this._lastQuestSignature = "";
      this._lastTrackerHudSignature = "";
      this._lastSagaModalSignature = "";
      this._lastTracker = null;
      this._lastJarlSnapshot = null;
      this._lastPrompt = null;
      this._compassMarkEls = [];
      this._cachedMapTerrain = null;
      this._cachedMapWorldRef = null;

      this._initCompassTape();
      this._bindUiEvents();
    }

    _initCompassTape() {
      if (!this.compassTape) {
        return;
      }
      this.compassTape.innerHTML = "";
      this._compassMarkEls = COMPASS_POINTS.map((pt) => {
        const el = document.createElement("span");
        el.className = "compass-mark" + (pt.cardinal ? " cardinal" : "") + (pt.north ? " north" : "");
        el.textContent = pt.label;
        this.compassTape.appendChild(el);
        return { el, angle: pt.angle };
      });
    }

    _bindUiEvents() {
      if (this.menuOptions) {
        this.menuOptions.addEventListener("click", (event) => {
          const btn = event.target.closest(".menu-option");
          if (!btn || btn.classList.contains("disabled")) {
            return;
          }
          const idx = Number(btn.dataset.index);
          if (Number.isInteger(idx) && typeof this._onSelectOption === "function") {
            this._onSelectOption(idx);
          }
        });
      }

      if (this.menuCloseBtn) {
        this.menuCloseBtn.addEventListener("click", () => {
          if (typeof this._onCloseMenu === "function") {
            this._onCloseMenu();
          } else {
            this.renderMenu(null);
          }
        });
      }

      if (this.mapCloseBtn) {
        this.mapCloseBtn.addEventListener("click", () => {
          this.toggleMap(false);
          if (typeof this._onCloseMap === "function") {
            this._onCloseMap();
          }
        });
      }

      if (this.sagaCloseBtn) {
        this.sagaCloseBtn.addEventListener("click", () => {
          this.toggleSagaModal(false);
          if (typeof this._onCloseSaga === "function") {
            this._onCloseSaga();
          }
        });
      }

      for (const tabBtn of this.sagaTabBtns) {
        tabBtn.addEventListener("click", () => {
          const targetTab = tabBtn.dataset.sagaTab;
          if (targetTab) {
            this._setSagaTab(targetTab);
          }
        });
      }

      const openSagaFromHud = (tabName, fromPause = false) => {
        if (fromPause) {
          this.togglePause(false);
        }
        if (typeof this._onOpenSaga === "function") {
          this._onOpenSaga(tabName || this._activeSagaTab);
        } else {
          this.toggleSagaModal(true, tabName || this._activeSagaTab);
        }
      };

      if (this.hintSaga) {
        this.hintSaga.addEventListener("click", () => openSagaFromHud("progress", false));
      }
      if (this.hudLevelTracker) {
        this.hudLevelTracker.addEventListener("click", () => openSagaFromHud("progress", false));
      }
      if (this.pauseSagaBtn) {
        this.pauseSagaBtn.addEventListener("click", () => openSagaFromHud("progress", true));
      }

      if (this.sagaModal) {
        this.sagaModal.addEventListener("click", (event) => {
          const houseBtn = event.target.closest("[data-jarl-house]");
          if (houseBtn && !houseBtn.disabled) {
            const houseId = houseBtn.dataset.jarlHouse;
            if (houseId && typeof this._onBuildHouse === "function") {
              this._onBuildHouse(houseId);
            }
            return;
          }

          const choiceBtn = event.target.closest("[data-jarl-dispute][data-jarl-choice]");
          if (choiceBtn && !choiceBtn.disabled) {
            const disputeId = choiceBtn.dataset.jarlDispute;
            const choiceId = choiceBtn.dataset.jarlChoice;
            if (disputeId && choiceId && typeof this._onResolveDispute === "function") {
              this._onResolveDispute(disputeId, choiceId);
            }
          }
        });
      }
    }

    setMenuClickHandler(fn) {
      this._onSelectOption = typeof fn === "function" ? fn : null;
    }

    setMenuCloseHandler(fn) {
      this._onCloseMenu = typeof fn === "function" ? fn : null;
    }

    setMapCloseHandler(fn) {
      this._onCloseMap = typeof fn === "function" ? fn : null;
    }

    setSagaCloseHandler(fn) {
      this._onCloseSaga = typeof fn === "function" ? fn : null;
    }

    setJarlActionHandlers(handlers) {
      const cfg = handlers && typeof handlers === "object" ? handlers : {};
      this._onBuildHouse = typeof cfg.onBuildHouse === "function" ? cfg.onBuildHouse : null;
      this._onResolveDispute = typeof cfg.onResolveDispute === "function" ? cfg.onResolveDispute : null;
      this._onOpenSaga = typeof cfg.onOpenSaga === "function" ? cfg.onOpenSaga : null;
    }

    _setSagaTab(tabName) {
      const validTabs = ["progress", "jarl", "chronicle"];
      const nextTab = validTabs.includes(tabName) ? tabName : "progress";
      this._activeSagaTab = nextTab;

      for (const btn of this.sagaTabBtns) {
        const isActive = btn.dataset.sagaTab === nextTab;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
      }

      for (const [key, pane] of Object.entries(this.sagaTabPanes)) {
        if (pane) {
          const isActive = key === nextTab;
          pane.classList.toggle("active", isActive);
          pane.classList.toggle("hidden", !isActive);
        }
      }

      if (this.sagaTabBody) {
        this.sagaTabBody.scrollTop = 0;
      }
    }

    toggleSagaModal(forceBool, tabName) {
      if (!this.sagaModal) {
        return false;
      }
      if (tabName) {
        this._setSagaTab(tabName);
      }
      const nextOpen = typeof forceBool === "boolean"
        ? forceBool
        : this.sagaModal.classList.contains("hidden");
      this.sagaModal.classList.toggle("hidden", !nextOpen);
      if (nextOpen && (this._lastTracker || this._lastJarlSnapshot)) {
        this.renderSagaModal(this._lastTracker, this._lastJarlSnapshot);
      }
      return nextOpen;
    }

    isSagaModalOpen() {
      return Boolean(this.sagaModal && !this.sagaModal.classList.contains("hidden"));
    }

    showCutscene(title, caption, visible) {
      if (!this.cutsceneOverlay) {
        return;
      }
      const isVisible = Boolean(visible);
      if (this.cutsceneTitle && title !== undefined && title !== null) {
        this.cutsceneTitle.textContent = String(title);
      }
      if (this.cutsceneCaption && caption !== undefined && caption !== null) {
        this.cutsceneCaption.textContent = String(caption);
      }
      this.cutsceneOverlay.classList.toggle("active", isVisible);
      this.cutsceneOverlay.setAttribute("aria-hidden", String(!isVisible));
      const hudRoot = document.querySelector("#hud");
      if (hudRoot) {
        hudRoot.classList.toggle("cutscene-active", isVisible);
      }
    }

    showToast(title, subtitle = "", tone = "info") {
      if (!this.toastContainer) {
        return;
      }
      const toast = document.createElement("div");
      toast.className = `norse-toast tone-${tone || "info"}`;
      toast.innerHTML = `
        <div class="toast-title">${escapeHtml(title)}</div>
        ${subtitle ? `<div class="toast-subtitle">${escapeHtml(subtitle)}</div>` : ""}
      `;
      this.toastContainer.appendChild(toast);

      // Cap visible toasts to 4
      while (this.toastContainer.children.length > 4) {
        this.toastContainer.removeChild(this.toastContainer.firstChild);
      }

      window.setTimeout(() => {
        toast.classList.add("fade-out");
        window.setTimeout(() => {
          if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
          }
        }, 300);
      }, tone === "gold" ? 4400 : 3200);
    }

    toggleMap(forceBool) {
      if (!this.mapModal) {
        return false;
      }
      const nextOpen = typeof forceBool === "boolean"
        ? forceBool
        : this.mapModal.classList.contains("hidden");
      this.mapModal.classList.toggle("hidden", !nextOpen);
      return nextOpen;
    }

    isMapOpen() {
      return Boolean(this.mapModal && !this.mapModal.classList.contains("hidden"));
    }

    togglePause(forceBool) {
      if (!this.pauseModal) {
        return false;
      }
      const nextOpen = typeof forceBool === "boolean"
        ? forceBool
        : this.pauseModal.classList.contains("hidden");
      this.pauseModal.classList.toggle("hidden", !nextOpen);
      return nextOpen;
    }

    isPauseOpen() {
      return Boolean(this.pauseModal && !this.pauseModal.classList.contains("hidden"));
    }

    showFadeOverlay(text, visible) {
      if (!this.sleepOverlay) {
        return;
      }
      if (this.sleepOverlayText && text) {
        this.sleepOverlayText.textContent = text;
      }
      this.sleepOverlay.classList.toggle("hidden", !visible);
    }

    showVictoryBanner(onContinue) {
      if (!this.victoryModal) {
        return;
      }
      this.victoryModal.classList.remove("hidden");
      if (this.victoryContinueBtn) {
        this.victoryContinueBtn.onclick = () => {
          this.victoryModal.classList.add("hidden");
          if (typeof onContinue === "function") {
            onContinue();
          }
        };
      }
    }

    renderMenu(menuState) {
      if (!this.menuRoot || !this.menuOptions) {
        return;
      }

      if (!menuState?.open) {
        if (!this.menuRoot.classList.contains("hidden")) {
          this.menuRoot.classList.add("hidden");
          this.menuOptions.innerHTML = "";
          this._lastMenuSignature = "";
        }
        return;
      }

      const options = Array.isArray(menuState.options) ? menuState.options : [];
      const signature = JSON.stringify({
        t: menuState.title,
        s: menuState.subtitle,
        f: menuState.footer,
        o: options.map((o) => [o.title, o.note, o.description, Boolean(o.disabled)]),
      });

      this.menuRoot.classList.remove("hidden");
      if (signature === this._lastMenuSignature) {
        return;
      }
      this._lastMenuSignature = signature;

      if (this.menuTitle) {
        this.menuTitle.textContent = menuState.title || "Settlement Station";
      }
      if (this.menuSubtitle) {
        this.menuSubtitle.textContent = menuState.subtitle || "";
      }
      if (this.menuFooter) {
        this.menuFooter.textContent = menuState.footer || "Press 1–9 or click an option · Q to close";
      }

      this.menuOptions.innerHTML = options.map((option, index) => {
        const note = option.note ? `<span class="menu-option-note">${escapeHtml(option.note)}</span>` : "";
        const desc = option.description ? `<div class="menu-option-desc">${escapeHtml(option.description)}</div>` : "";
        return `
          <button type="button" class="menu-option${option.disabled ? " disabled" : ""}" data-index="${index}">
            <div class="menu-option-head">
              <span class="menu-option-index">[${index + 1}]</span>
              <span class="menu-option-title">${escapeHtml(option.title)}</span>
              ${note}
            </div>
            ${desc}
          </button>
        `;
      }).join("");
    }

    _updateCompass(playerYaw, playerPos, waypoint) {
      const yaw = Number.isFinite(playerYaw) ? playerYaw : 0;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      // Bearing clockwise from North (-Z)
      const heading = Math.atan2(fx, -fz);
      const fovRad = 1.48; // ~85 degrees each side

      for (const mark of this._compassMarkEls) {
        const diff = normalizeAngle(mark.angle - heading);
        const norm = diff / fovRad;
        if (Math.abs(norm) > 1.05) {
          mark.el.style.opacity = "0";
        } else {
          const pct = 50 + norm * 48;
          const fade = clamp(1 - Math.max(0, Math.abs(norm) - 0.72) / 0.33, 0, 1);
          mark.el.style.left = `${pct.toFixed(2)}%`;
          mark.el.style.opacity = fade.toFixed(2);
        }
      }

      if (waypoint && playerPos && this.compassMarker && this.compassObjective) {
        const dx = (waypoint.x || 0) - (playerPos.x || 0);
        const dz = (waypoint.z || 0) - (playerPos.z || 0);
        const dist = Math.round(Math.hypot(dx, dz));
        const targetBearing = Math.atan2(dx, -dz);
        const rel = normalizeAngle(targetBearing - heading);
        const clampedNorm = clamp(rel / fovRad, -0.94, 0.94);

        this.compassMarker.classList.remove("hidden");
        this.compassMarker.style.left = `${(50 + clampedNorm * 48).toFixed(2)}%`;
        this.compassObjective.textContent = `${waypoint.label || "Objective"} · ${dist}m`;
      } else {
        if (this.compassMarker) {
          this.compassMarker.classList.add("hidden");
        }
        if (this.compassObjective) {
          this.compassObjective.textContent = "All Fjord Objectives Complete";
        }
      }
    }

    _formatRoleBadge(task) {
      if (!task || (!task.roleExclusive && !task.roleTag)) {
        return "";
      }
      const rawTag = String(task.roleTag || "CALLING").replace(/^\[|\]$/g, "").trim();
      const upper = rawTag.toUpperCase() || "CALLING";
      const lower = upper.toLowerCase();
      let roleClass = "generic";
      if (lower.includes("warrior")) roleClass = "warrior";
      else if (lower.includes("fisher")) roleClass = "fisherman";
      else if (lower.includes("smith")) roleClass = "blacksmith";
      else if (lower.includes("shepherd")) roleClass = "shepherd";
      return `<span class="role-badge role-${roleClass}">[${escapeHtml(upper)}]</span>`;
    }

    _renderProgressTab(tracker) {
      const pane = this.sagaTabPanes.progress;
      if (!pane) {
        return;
      }

      if (!tracker) {
        pane.innerHTML = `<div class="saga-empty-state">Your Viking saga is awakening. Begin your journey to chart the Road to Jarl.</div>`;
        return;
      }

      const currentLevel = tracker.currentLevel ?? 1;
      const totalLevels = tracker.totalLevels ?? 8;
      const isJarl = Boolean(tracker.isJarl);
      const currentRank = tracker.currentRank || "Outsider";
      const nextRank = tracker.nextRank || (isJarl ? "High Jarl" : "Settler");
      const pct = clamp(Math.round(Number(tracker.percentToJarl) || 0), 0, 100);
      const chapters = Array.isArray(tracker.chapters) ? tracker.chapters : [];
      const sideQuests = Array.isArray(tracker.sideQuests) ? tracker.sideQuests : [];

      const pipsHtml = Array.from({ length: totalLevels }, (_, idx) => {
        const ch = chapters[idx];
        const status = ch?.status || (idx + 1 < currentLevel ? "completed" : idx + 1 === currentLevel ? "current" : "locked");
        const pipClass = status === "completed" || status === "done" || isJarl
          ? "done"
          : (status === "current" || status === "active" ? "current" : "");
        return `<div class="road-pip ${pipClass}">Ch.${idx + 1}</div>`;
      }).join("");

      const chaptersHtml = chapters.map((ch, idx) => {
        const num = ch.number ?? (ch.index != null ? ch.index + 1 : idx + 1);
        const rawStatus = String(ch.status || "locked").toLowerCase();
        const isDone = rawStatus === "completed" || rawStatus === "done";
        const isCurrent = rawStatus === "current" || rawStatus === "active";
        const statusClass = isDone ? "completed" : (isCurrent ? "current" : "locked");
        const statusLabel = isDone ? "✓ Completed" : (isCurrent ? "◆ Active" : "🔒 Locked");
        const tasks = Array.isArray(ch.tasks) ? ch.tasks : [];

        const tasksHtml = tasks.map((task) => {
          const tDone = Boolean(task.done);
          const isRole = Boolean(task.roleExclusive || task.roleTag);
          const icon = tDone ? "✓" : (isCurrent ? "◆" : "○");
          return `
            <li class="chapter-task-row${tDone ? " done" : ""}${isRole ? " role-exclusive" : ""}">
              <span class="chapter-task-left">
                <span class="chapter-task-check">${icon}</span>
                <span class="chapter-task-text">${escapeHtml(task.label || "")}</span>
                ${this._formatRoleBadge(task)}
              </span>
              <span class="chapter-task-count">${task.current ?? 0}/${task.target ?? 1}</span>
            </li>
          `;
        }).join("");

        return `
          <div class="chapter-card status-${statusClass}">
            <div class="chapter-card-head">
              <div class="chapter-card-title-group">
                <span class="chapter-num-badge">Level ${num}</span>
                <span class="chapter-card-name">${escapeHtml(ch.title || `Chapter ${num}`)}</span>
                ${ch.rankEarned ? `<span class="chapter-rank-reward">Rank: ${escapeHtml(ch.rankEarned)}</span>` : ""}
              </div>
              <span class="chapter-status-pill ${statusClass}">${statusLabel}</span>
            </div>
            <ul class="chapter-tasks">${tasksHtml}</ul>
          </div>
        `;
      }).join("");

      const completedSideCount = sideQuests.filter((sq) => sq && (sq.done || sq.completed || sq.status === "completed")).length;
      const sideQuestsHtml = sideQuests.length > 0
        ? `<div class="side-quests-grid">${sideQuests.map((sq) => {
            const done = Boolean(sq.done || sq.completed || sq.status === "completed");
            const available = sq.status === "available" || sq.accepted === false;
            const statusText = done ? "✓ Completed" : (available ? "Available" : "◆ Active");
            const statusCls = done ? "completed" : (available ? "locked" : "current");
            const titleText = sq.title || sq.label || "Villager Request";
            const descText = sq.title && sq.label && sq.title !== sq.label ? sq.label : (sq.description || "");
            const rewardText = sq.rewardText
              || (sq.silver || sq.renown ? `+${sq.silver || 0} Silver · +${sq.renown || 0} Renown` : "");
            return `
              <div class="side-quest-card${done ? " done" : ""}">
                <div class="side-quest-top">
                  <div class="side-quest-title">${escapeHtml(titleText)}</div>
                  <span class="chapter-status-pill ${statusCls}">${statusText}</span>
                </div>
                ${descText ? `<div class="side-quest-label">${escapeHtml(descText)}</div>` : ""}
                <div class="side-quest-foot">
                  <span>${sq.giver ? `From ${escapeHtml(sq.giver)}` : escapeHtml(rewardText)}</span>
                  <span class="chapter-task-count">${sq.current ?? 0}/${sq.target ?? 1}</span>
                </div>
              </div>
            `;
          }).join("")}</div>`
        : `<div class="saga-empty-state">Speak with villagers across the fjord to take on optional side quests and earn extra silver and renown.</div>`;

      pane.innerHTML = `
        <div class="saga-hero-card">
          <div class="saga-hero-top">
            <div>
              <div class="saga-level-pill">Level ${currentLevel} / ${totalLevels}</div>
              <div class="saga-rank-line">
                <span>${escapeHtml(currentRank)}</span>
                ${isJarl
                  ? `<span class="saga-rank-arrow">·</span><span class="saga-rank-next">High Seat Claimed</span>`
                  : `<span class="saga-rank-arrow">→</span><span class="saga-rank-next">${escapeHtml(nextRank)}</span>`}
              </div>
            </div>
            <div class="saga-pct-readout">
              <div class="saga-pct-big">${pct}%</div>
              <div class="saga-pct-sub">${isJarl ? "Jarl Crowned" : "to Jarl"}</div>
            </div>
          </div>
          <div class="road-bar-track">
            <div class="road-bar-fill" style="width: ${pct}%;"></div>
          </div>
          <div class="road-pips">${pipsHtml}</div>
        </div>

        <div class="saga-section-head">
          <div class="saga-section-title">The 8 Chapters of the Saga</div>
          <div class="saga-section-meta">${chapters.length} Chapters · Role tasks marked with glowing crest</div>
        </div>
        <div class="chapters-list">${chaptersHtml}</div>

        <div class="saga-section-head">
          <div class="saga-section-title">Optional Villager Side Quests</div>
          <div class="saga-section-meta">${completedSideCount} / ${sideQuests.length} Completed</div>
        </div>
        ${sideQuestsHtml}
      `;
    }

    _renderJarlTab(jarlSnapshot) {
      const pane = this.sagaTabPanes.jarl;
      if (!pane) {
        return;
      }

      const jarl = jarlSnapshot || {
        unlocked: false,
        treasury: 0,
        population: 8,
        morale: 65,
        foodReserve: 12,
        dailyIncome: 0,
        builtHouses: 0,
        houses: [],
        disputes: [],
        jarlQuests: [],
      };

      const unlocked = Boolean(jarl.unlocked);
      const moraleVal = clamp(Math.round(Number(jarl.morale) || 0), 0, 100);
      const moraleClass = moraleVal >= 70 ? "good" : (moraleVal < 40 ? "warn" : "gold");
      const houses = Array.isArray(jarl.houses) ? jarl.houses : [];
      const disputes = Array.isArray(jarl.disputes) ? jarl.disputes : [];
      const jarlQuests = Array.isArray(jarl.jarlQuests) ? jarl.jarlQuests : [];
      const builtCount = Number.isFinite(jarl.builtHouses)
        ? jarl.builtHouses
        : houses.filter((h) => h && h.built).length;

      const lockedBannerHtml = unlocked ? "" : `
        <div class="jarl-locked-banner">
          <div class="jarl-locked-icon">👑</div>
          <div>
            <div class="jarl-locked-title">The High Seat Awaits</div>
            <div class="jarl-locked-desc">Complete Chapter 8 to claim the High Seat and govern the Fjord! Preview your growing settlement below.</div>
          </div>
        </div>
      `;

      const goalsHtml = jarlQuests.length > 0
        ? `
          <div class="saga-section-head">
            <div class="saga-section-title">Jarl Ruling Goals</div>
            <div class="saga-section-meta">${jarlQuests.filter((q) => q.done).length} / ${jarlQuests.length} Fulfilled</div>
          </div>
          <div class="jarl-goals-list">
            ${jarlQuests.map((q) => `
              <div class="jarl-goal-card${q.done ? " done" : ""}">
                <div class="jarl-goal-head">
                  <span class="jarl-goal-title">${q.done ? "✓" : "◆"} ${escapeHtml(q.title || q.label || "Ruling Goal")}</span>
                  <span class="chapter-task-count">${q.current ?? 0}/${q.target ?? 1}</span>
                </div>
                ${q.label && q.title && q.label !== q.title ? `<div class="jarl-goal-label">${escapeHtml(q.label)}</div>` : ""}
              </div>
            `).join("")}
          </div>
        `
        : "";

      const housesHtml = houses.length > 0
        ? `
          <div class="jarl-houses-grid">
            ${houses.map((house) => {
              const built = Boolean(house.built);
              const canBuild = unlocked && !built && Boolean(house.canAfford);
              const gains = [];
              if (house.popGain) gains.push(`+${house.popGain} Pop`);
              if (house.moraleGain) gains.push(`+${house.moraleGain}% Morale`);
              if (house.incomeGain) gains.push(`+${house.incomeGain} Silver/day`);

              let btnLabel = "Build House";
              let btnClass = "norse-btn primary jarl-action-btn";
              let btnDisabled = false;
              if (built) {
                btnLabel = "✓ Constructed";
                btnClass = "norse-btn secondary jarl-action-btn";
                btnDisabled = true;
              } else if (!unlocked) {
                btnLabel = "Jarl Only";
                btnClass = "norse-btn ghost jarl-action-btn";
                btnDisabled = true;
              } else if (!house.canAfford) {
                btnLabel = "Need Stores";
                btnClass = "norse-btn secondary jarl-action-btn";
                btnDisabled = true;
              }

              return `
                <div class="jarl-house-card${built ? " built" : ""}">
                  <div class="jarl-house-head">
                    <div class="jarl-house-name">${escapeHtml(house.name || "Viking Holding")}</div>
                    ${built ? `<span class="chapter-status-pill completed">Built</span>` : ""}
                  </div>
                  <div class="jarl-house-desc">${escapeHtml(house.description || "")}</div>
                  ${gains.length > 0 ? `<div class="jarl-gains-row">${gains.map((g) => `<span class="gain-chip">${escapeHtml(g)}</span>`).join("")}</div>` : ""}
                  <div class="jarl-house-foot">
                    <span class="jarl-house-cost">${escapeHtml(house.costText || "")}</span>
                    <button
                      type="button"
                      class="${btnClass}"
                      data-jarl-house="${escapeHtml(house.id || "")}"
                      ${btnDisabled || !canBuild ? "disabled" : ""}
                    >${btnLabel}</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `
        : `<div class="saga-empty-state">New settlement holdings become available for construction once the Council convenes.</div>`;

      const disputesHtml = disputes.length > 0
        ? `
          <div class="jarl-disputes-list">
            ${disputes.map((d) => {
              const resolved = Boolean(d.resolved);
              const choices = Array.isArray(d.choices) ? d.choices : [];
              const letters = ["A", "B", "C", "D"];
              return `
                <div class="dispute-card${resolved ? " resolved" : ""}">
                  <div class="dispute-head">
                    <div class="dispute-title">${escapeHtml(d.title || "Village Matter")}</div>
                    <span class="chapter-status-pill ${resolved ? "completed" : (unlocked ? "current" : "locked")}">
                      ${resolved ? "✓ Decree Passed" : (unlocked ? "Awaiting Decree" : "Locked")}
                    </span>
                  </div>
                  <div class="dispute-prompt">${escapeHtml(d.prompt || "")}</div>
                  <div class="dispute-choices">
                    ${choices.map((ch, idx) => {
                      const isChosen = resolved && d.chosenId === ch.id;
                      const isUnchosen = resolved && d.chosenId !== ch.id;
                      const disabled = resolved || !unlocked;
                      return `
                        <button
                          type="button"
                          class="dispute-choice-btn${isChosen ? " chosen" : ""}${isUnchosen ? " unchosen" : ""}"
                          data-jarl-dispute="${escapeHtml(d.id || "")}"
                          data-jarl-choice="${escapeHtml(ch.id || "")}"
                          ${disabled ? "disabled" : ""}
                        >
                          <span class="choice-option-tag">${isChosen ? "✓ Enacted" : `Option ${letters[idx] || idx + 1}`}</span>
                          <span class="choice-label">${escapeHtml(ch.label || "")}</span>
                          ${ch.effectText ? `<span class="choice-effect">${escapeHtml(ch.effectText)}</span>` : ""}
                          ${ch.worldEffect ? `<span class="choice-world-effect">🌍 ${escapeHtml(ch.worldEffect)}</span>` : ""}
                        </button>
                      `;
                    }).join("")}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `
        : `<div class="saga-empty-state">The village hearth is calm. Disputes and Jarl decrees will appear as your settlement grows.</div>`;

      pane.innerHTML = `
        ${lockedBannerHtml}

        <div class="saga-section-head">
          <div class="saga-section-title">Village Economy Dashboard</div>
          <div class="saga-section-meta">${unlocked ? "Council in Session" : "Settlement Overview"}</div>
        </div>
        <div class="economy-grid">
          <div class="economy-tile">
            <div class="economy-icon">◈</div>
            <div class="economy-value silver">${Number(jarl.treasury ?? 0)}</div>
            <div class="economy-label">Treasury Silver</div>
          </div>
          <div class="economy-tile">
            <div class="economy-icon">👥</div>
            <div class="economy-value">${Number(jarl.population ?? 0)}</div>
            <div class="economy-label">Population</div>
          </div>
          <div class="economy-tile">
            <div class="economy-icon">🔥</div>
            <div class="economy-value ${moraleClass}">${moraleVal}%</div>
            <div class="economy-label">Morale</div>
          </div>
          <div class="economy-tile">
            <div class="economy-icon">🍖</div>
            <div class="economy-value">${Number(jarl.foodReserve ?? 0)}</div>
            <div class="economy-label">Food Reserve</div>
          </div>
          <div class="economy-tile">
            <div class="economy-icon">⚖️</div>
            <div class="economy-value gold">+${Number(jarl.dailyIncome ?? 0)}</div>
            <div class="economy-label">Daily Income</div>
          </div>
        </div>

        ${goalsHtml}

        <div class="saga-section-head">
          <div class="saga-section-title">Expand the Settlement (Build New 3D Houses)</div>
          <div class="saga-section-meta">${builtCount} / ${houses.length || 6} Houses Built</div>
        </div>
        ${housesHtml}

        <div class="saga-section-head">
          <div class="saga-section-title">Village Disputes &amp; Decrees</div>
          <div class="saga-section-meta">${disputes.filter((d) => d.resolved).length} / ${disputes.length} Resolved</div>
        </div>
        ${disputesHtml}
      `;
    }

    _renderChronicleTab(jarlSnapshot) {
      const pane = this.sagaTabPanes.chronicle;
      if (!pane) {
        return;
      }

      const chronicle = Array.isArray(jarlSnapshot?.chronicle) ? jarlSnapshot.chronicle : [];
      const rawSummary = jarlSnapshot?.endingSummary;
      const summary = typeof rawSummary === "string"
        ? rawSummary
        : (rawSummary && typeof rawSummary === "object"
            ? `${rawSummary.legacyTitle ? rawSummary.legacyTitle + " — " : ""}${rawSummary.epilogue || ""}`
            : "Your saga is still being carved into the runestones of the fjord. Every chapter conquered and every decree spoken from the High Seat will shape how the skalds remember your reign.");

      const entriesHtml = chronicle.length > 0
        ? `
          <div class="chronicle-timeline">
            ${chronicle.map((entry) => {
              const tone = String(entry.tone || "info").toLowerCase().replace(/[^a-z0-9_-]/g, "");
              return `
                <article class="chronicle-entry tone-${tone || "info"}">
                  <div class="chronicle-entry-head">
                    <span class="chronicle-day-pill">Day ${entry.day ?? 1}</span>
                    <div class="chronicle-entry-title">${escapeHtml(entry.title || "Saga Milestone")}</div>
                  </div>
                  ${entry.summary ? `<div class="chronicle-entry-summary">${escapeHtml(entry.summary)}</div>` : ""}
                </article>
              `;
            }).join("")}
          </div>
        `
        : `<div class="saga-empty-state">No deeds inscribed yet. Complete Saga chapters, construct new holdings, and pass decrees to write the Fjord Chronicle.</div>`;

      pane.innerHTML = `
        <div class="chronicle-summary-card">
          <div class="rune-divider">ᛟ ━━━ ᛉ ━━━ ᛟ</div>
          <div class="chronicle-summary-kicker">Living Tale of the Settlement</div>
          <p class="chronicle-summary-text">${escapeHtml(summary)}</p>
        </div>

        <div class="saga-section-head">
          <div class="saga-section-title">Chronicle of Deeds &amp; Decrees</div>
          <div class="saga-section-meta">${chronicle.length} ${chronicle.length === 1 ? "Entry" : "Entries"}</div>
        </div>
        ${entriesHtml}
      `;
    }

    renderSagaModal(tracker, jarlSnapshot) {
      if (tracker) {
        this._lastTracker = tracker;
      }
      if (jarlSnapshot) {
        this._lastJarlSnapshot = jarlSnapshot;
      }

      const effTracker = tracker || this._lastTracker;
      const effJarl = jarlSnapshot || this._lastJarlSnapshot;
      const sig = JSON.stringify({ t: effTracker || null, j: effJarl || null });
      if (sig === this._lastSagaModalSignature) {
        return;
      }
      this._lastSagaModalSignature = sig;

      const prevScroll = this.sagaTabBody ? this.sagaTabBody.scrollTop : 0;
      this._renderProgressTab(effTracker);
      this._renderJarlTab(effJarl);
      this._renderChronicleTab(effJarl);
      if (this.sagaTabBody) {
        this.sagaTabBody.scrollTop = prevScroll;
      }
    }

    _updateQuests(questSnapshot, tracker) {
      if (!questSnapshot || !this.sagaTaskList || !this.dailyQuestList) {
        return;
      }
      const sig = JSON.stringify(questSnapshot);
      if (sig === this._lastQuestSignature) {
        return;
      }
      this._lastQuestSignature = sig;

      const totalCh = questSnapshot.totalChapters || tracker?.totalLevels || 8;
      if (this.sagaChapterBadge) {
        this.sagaChapterBadge.textContent = questSnapshot.sagaDone
          ? "JARL"
          : `${questSnapshot.chapterNumber || (questSnapshot.chapterIndex + 1)} / ${totalCh}`;
      }
      if (this.sagaChapterTitle) {
        this.sagaChapterTitle.textContent = questSnapshot.chapterTitle || "The Path to Jarl";
      }

      const sagaTasks = Array.isArray(questSnapshot.sagaTasks) ? questSnapshot.sagaTasks : [];
      this.sagaTaskList.innerHTML = sagaTasks.map((task) => {
        const roleBadge = (task.roleExclusive || task.roleTag)
          ? `<span class="quest-role-star" title="${escapeHtml(task.roleTag || "Calling Task")}">★</span>`
          : "";
        return `
          <li class="quest-item${task.done ? " done" : ""}">
            <span class="quest-label-wrap">
              <span class="quest-check">${task.done ? "✓" : "◆"}</span>${escapeHtml(task.label)}${roleBadge}
            </span>
            <span class="quest-progress">${task.current}/${task.target}</span>
          </li>
        `;
      }).join("");

      const dailies = Array.isArray(questSnapshot.dailyQuests) ? questSnapshot.dailyQuests : [];
      this.dailyQuestList.innerHTML = dailies.map((q) => `
        <li class="quest-item${q.done || q.completed ? " done" : ""}">
          <span class="quest-label-wrap">
            <span class="quest-check">${q.done || q.completed ? "✓" : "◇"}</span>${escapeHtml(q.label)}
            <span class="quest-reward-tag">+${q.silver || 0} Silver · +${q.renown || 0} Renown</span>
          </span>
          <span class="quest-progress">${q.current}/${q.target}</span>
        </li>
      `).join("");
    }

    _updateHudTracker(tracker, questSnapshot) {
      const sideQuestsSource = Array.isArray(tracker?.sideQuests)
        ? tracker.sideQuests
        : (Array.isArray(questSnapshot?.sideQuests) ? questSnapshot.sideQuests : []);

      const activeSideQuests = sideQuestsSource.filter((sq) => {
        if (!sq) return false;
        if (sq.status === "locked" || sq.status === "available" || sq.status === "claimed") return false;
        if (sq.accepted === false) return false;
        if (sq.done || sq.completed || sq.status === "completed") return false;
        return true;
      });

      const hudPayload = tracker
        ? {
            lv: tracker.currentLevel ?? 1,
            tot: tracker.totalLevels ?? 8,
            isJarl: Boolean(tracker.isJarl),
            cur: tracker.currentRank || "Outsider",
            nxt: tracker.nextRank || "",
            pct: clamp(Math.round(Number(tracker.percentToJarl) || 0), 0, 100),
            sq: activeSideQuests,
          }
        : (questSnapshot
            ? {
                lv: questSnapshot.chapterNumber || ((questSnapshot.chapterIndex || 0) + 1),
                tot: questSnapshot.totalChapters || 8,
                isJarl: Boolean(questSnapshot.sagaDone),
                cur: questSnapshot.sagaDone ? "Jarl" : "Viking",
                nxt: questSnapshot.sagaDone ? "" : "Jarl",
                pct: questSnapshot.sagaDone
                  ? 100
                  : clamp(Math.round((((questSnapshot.chapterNumber || 1) - 1) / (questSnapshot.totalChapters || 8)) * 100), 0, 100),
                sq: activeSideQuests,
              }
            : null);

      if (!hudPayload) {
        return;
      }

      const sig = JSON.stringify(hudPayload);
      if (sig === this._lastTrackerHudSignature) {
        return;
      }
      this._lastTrackerHudSignature = sig;

      if (this.hudLevelText) {
        this.hudLevelText.textContent = hudPayload.isJarl
          ? `Lv ${hudPayload.tot}/${hudPayload.tot} · ${hudPayload.cur}`
          : `Lv ${hudPayload.lv}/${hudPayload.tot} · ${hudPayload.cur}${hudPayload.nxt ? ` → ${hudPayload.nxt}` : ""}`;
      }
      if (this.hudLevelPct) {
        this.hudLevelPct.textContent = `${hudPayload.pct}%`;
      }
      if (this.hudLevelFill) {
        this.hudLevelFill.style.width = `${hudPayload.pct}%`;
      }

      if (this.sideQuestSection && this.sideQuestList) {
        if (activeSideQuests.length === 0) {
          this.sideQuestSection.classList.add("hidden");
          this.sideQuestList.innerHTML = "";
        } else {
          this.sideQuestSection.classList.remove("hidden");
          this.sideQuestList.innerHTML = activeSideQuests.map((sq) => {
            const label = sq.label || sq.title || "Villager Request";
            const rewardTag = sq.rewardText
              || (sq.silver || sq.renown ? `+${sq.silver || 0} Silver · +${sq.renown || 0} Renown` : "");
            return `
              <li class="quest-item">
                <span class="quest-label-wrap">
                  <span class="quest-check">✦</span>${escapeHtml(label)}
                  ${rewardTag ? `<span class="quest-reward-tag">${escapeHtml(rewardTag)}</span>` : ""}
                </span>
                <span class="quest-progress">${sq.current ?? 0}/${sq.target ?? 1}</span>
              </li>
            `;
          }).join("");
        }
      }
    }

    _updateMinigame(minigameState) {
      if (!this.minigameBar) {
        return;
      }
      if (!minigameState || !minigameState.active) {
        this.minigameBar.classList.add("hidden");
        return;
      }

      this.minigameBar.classList.remove("hidden");
      if (this.minigameTitle) {
        this.minigameTitle.textContent = minigameState.title || "Timing Challenge";
      }
      if (this.minigameHits) {
        if (Number.isFinite(minigameState.hits) && Number.isFinite(minigameState.targetHits)) {
          this.minigameHits.textContent = `Hits: ${minigameState.hits} / ${minigameState.targetHits}`;
        } else if (minigameState.hitsText) {
          this.minigameHits.textContent = minigameState.hitsText;
        } else {
          this.minigameHits.textContent = "";
        }
      }

      const needle = clamp(
        minigameState.needle ?? minigameState.position ?? minigameState.cursor ?? 0.5,
        0,
        1
      );
      const defaultWidth = clamp(minigameState.zoneWidth ?? 0.24, 0.06, 0.8);
      const zoneStart = clamp(
        minigameState.zoneStart ?? (0.5 - defaultWidth * 0.5),
        0,
        1 - 0.05
      );
      const zoneEnd = clamp(
        minigameState.zoneEnd ?? (zoneStart + defaultWidth),
        zoneStart + 0.05,
        1
      );

      if (this.minigameZone) {
        this.minigameZone.style.left = `${(zoneStart * 100).toFixed(2)}%`;
        this.minigameZone.style.width = `${((zoneEnd - zoneStart) * 100).toFixed(2)}%`;
      }
      if (this.minigameNeedle) {
        this.minigameNeedle.style.left = `${(needle * 100).toFixed(2)}%`;
        const inZone = needle >= zoneStart && needle <= zoneEnd;
        this.minigameNeedle.classList.toggle("in-zone", inZone);
      }
      if (this.minigamePrompt && minigameState.prompt) {
        this.minigamePrompt.innerHTML = formatPromptWithKeycaps(minigameState.prompt);
      }
    }

    _updateOverlays(stats, nearFire) {
      if (!stats) {
        return;
      }
      if (this.frostOverlay) {
        const warmth = Number(stats.warmth) || 0;
        const frostStrength = warmth < 25 ? clamp((25 - warmth) / 25, 0.12, 1) : 0;
        this.frostOverlay.style.opacity = frostStrength.toFixed(2);
      }
      if (this.warmthOverlay) {
        const warmth = Number(stats.warmth) || 0;
        const glowStrength = nearFire && warmth < 88 ? clamp((90 - warmth) / 70, 0.2, 0.85) : 0;
        this.warmthOverlay.style.opacity = glowStrength.toFixed(2);
      }
    }

    update(stateOrStats, clock, mode, prompt, transientMessage, inventory, weatherLabel, menuState) {
      // Normalize both new single-object state API and legacy positional arguments
      const state = (stateOrStats && typeof stateOrStats === "object" && "stats" in stateOrStats)
        ? stateOrStats
        : {
            stats: stateOrStats,
            clockText: clock,
            dayNumber: 1,
            mode,
            prompt,
            message: transientMessage,
            inventory,
            weatherLabel,
            menuState,
          };

      const stats = state.stats || { health: 100, hunger: 100, stamina: 100, warmth: 100 };
      const inv = state.inventory || {};

      // 4 survival bars
      const healthVal = stats.health ?? 100;
      const hungerVal = stats.hunger ?? 100;
      const staminaVal = stats.stamina ?? stats.energy ?? 100;
      const warmthVal = stats.warmth ?? 100;

      setBar(this.healthFill, this.healthValue, healthVal);
      setBar(this.hungerFill, this.hungerValue, hungerVal);
      setBar(this.staminaFill, this.staminaValue, staminaVal);
      setBar(this.warmthFill, this.warmthValue, warmthVal);

      if (this.healthRow) this.healthRow.classList.toggle("alert-danger", healthVal < 30);
      if (this.hungerRow) this.hungerRow.classList.toggle("alert-danger", hungerVal < 20);
      if (this.staminaRow) this.staminaRow.classList.toggle("alert-danger", staminaVal < 15);
      if (this.warmthRow) this.warmthRow.classList.toggle("alert-frost", warmthVal < 25);

      // Identity & Inventory
      if (this.rankLabel) {
        this.rankLabel.textContent = inv.rank || inv.status || "Outsider";
      }
      if (this.roleLabel) {
        this.roleLabel.textContent = inv.role || "Fisherman";
      }
      if (this.reputationValue) {
        this.reputationValue.textContent = String(inv.reputation ?? 0);
      }
      for (const [key, element] of Object.entries(this.inventoryEls)) {
        if (element) {
          element.textContent = String(inv[key] ?? 0);
        }
      }

      // Equipped gear badges
      const gear = inv.gear || {};
      for (const [gearKey, badgeEl] of Object.entries(this.gearBadgeEls)) {
        if (badgeEl) {
          const owned = Boolean(gear[gearKey]);
          badgeEl.classList.toggle("owned", owned);
          badgeEl.classList.toggle("locked", !owned);
        }
      }

      // World metadata
      if (this.dayLabel) {
        this.dayLabel.textContent = `Day ${state.dayNumber ?? 1}`;
      }
      if (this.clockLabel) {
        this.clockLabel.textContent = state.clockText || "06:00";
      }
      if (this.weatherLabel) {
        this.weatherLabel.textContent = state.weatherLabel || "Clear Sky";
      }
      if (this.locationLabel) {
        this.locationLabel.textContent = state.location || "Fjord Settlement";
      }
      if (this.stateLabel) {
        this.stateLabel.textContent = MODE_LABELS[state.mode] || state.mode || "On Foot";
      }

      // Mute indicator
      if (this.hintMute) {
        const muted = Boolean(state.isMuted);
        this.hintMute.innerHTML = `<kbd>V</kbd> ${muted ? "Muted" : "Audio"}`;
        this.hintMute.classList.toggle("muted-active", muted);
      }
      if (this.pauseAudioBtn) {
        this.pauseAudioBtn.textContent = state.isMuted ? "Unmute Audio" : "Mute Audio";
      }

      // Compass, Quests, Tracker, Minigame, Menu, Overlays
      this._updateCompass(state.playerYaw, state.playerPos, state.waypoint);
      this._updateQuests(state.questSnapshot, state.tracker);
      this._updateHudTracker(state.tracker, state.questSnapshot);
      if (state.tracker) {
        this._lastTracker = state.tracker;
      }
      if (state.jarlSnapshot) {
        this._lastJarlSnapshot = state.jarlSnapshot;
      }
      if (this.isSagaModalOpen() && (state.tracker || state.jarlSnapshot)) {
        this.renderSagaModal(state.tracker || this._lastTracker, state.jarlSnapshot || this._lastJarlSnapshot);
      }
      this._updateMinigame(state.minigameState);
      this.renderMenu(state.menuState);
      this._updateOverlays(stats, Boolean(state.nearFire));

      // Transient feedback message
      if (this.statusMessage) {
        if (state.message) {
          this.statusMessage.textContent = state.message;
          this.statusMessage.classList.remove("hidden");
        } else {
          this.statusMessage.classList.add("hidden");
        }
      }

      // Bottom interaction prompt
      const nextPrompt = state.prompt || "Explore the fjord with [WASD], sprint with [Shift], eat with [G], or open [J] Saga & [M] Map.";
      if (this.interactionLabel && nextPrompt !== this._lastPrompt) {
        this._lastPrompt = nextPrompt;
        this.interactionLabel.innerHTML = formatPromptWithKeycaps(nextPrompt);
      }
    }

    _buildMapTerrainCache(world, width, height) {
      const offscreen = document.createElement("canvas");
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext("2d");

      const worldSize = world?.worldSize || 256;
      const half = worldSize * 0.5;
      const waterLevel = world?.waterLevel ?? 0;

      // Deep fjord sea background
      const seaGrad = ctx.createRadialGradient(width * 0.5, height * 0.5, 40, width * 0.5, height * 0.5, width * 0.72);
      seaGrad.addColorStop(0, "#1c3645");
      seaGrad.addColorStop(1, "#0f1e28");
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, width, height);

      // Sample terrain elevation onto image data for crisp parchment/slate island topography
      if (world && typeof world.getTerrainHeight === "function") {
        const img = ctx.getImageData(0, 0, width, height);
        const data = img.data;

        for (let py = 0; py < height; py += 1) {
          const wz = (py / height) * worldSize - half;
          for (let px = 0; px < width; px += 1) {
            const wx = (px / width) * worldSize - half;
            const h = world.getTerrainHeight(wx, wz);
            const idx = (py * width + px) * 4;

            if (h <= waterLevel + 0.03) {
              // Shallow coastal turquoise rim near shore
              if (h > waterLevel - 0.65) {
                data[idx] = 43;
                data[idx + 1] = 86;
                data[idx + 2] = 104;
                data[idx + 3] = 255;
              }
              continue;
            }

            // Land elevation bands with subtle contour lines
            let r, g, b;
            if (h < 0.7) {
              // Shore sand / shingle
              r = 166; g = 142; b = 104;
            } else if (h < 3.6) {
              // Low meadow
              r = 116; g = 132; b = 90;
            } else if (h < 7.2) {
              // Highland moss
              r = 92; g = 107; b = 78;
            } else if (h < 11.5) {
              // Craggy stone
              r = 118; g = 114; b = 106;
            } else {
              // Snow-dusted peak
              r = 186; g = 184; b = 178;
            }

            // Contour ring darkening every 2.5m of elevation
            const contourDist = Math.abs((h % 2.5) - 1.25);
            if (contourDist > 1.14) {
              r = Math.max(0, r - 24);
              g = Math.max(0, g - 24);
              b = Math.max(0, b - 24);
            }

            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }

      // Subtle nautical chart grid & rhumb lines
      ctx.strokeStyle = "rgba(208, 162, 86, 0.13)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const pos = (width / 4) * i;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(width, pos);
        ctx.stroke();
      }

      // Decorative Norse compass rose in bottom-left corner
      const rx = 44;
      const ry = height - 44;
      ctx.save();
      ctx.strokeStyle = "rgba(208, 162, 86, 0.52)";
      ctx.fillStyle = "rgba(232, 168, 73, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx, ry, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx, ry - 24);
      ctx.lineTo(rx, ry + 24);
      ctx.moveTo(rx - 24, ry);
      ctx.lineTo(rx + 24, ry);
      ctx.stroke();
      ctx.font = "bold 11px Cinzel, Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("N", rx, ry - 27);
      ctx.restore();

      return offscreen;
    }

    renderMap(world, playerPos, playerYaw, boatPos, waypoint) {
      if (!this.mapCanvas) {
        return;
      }
      const ctx = this.mapCanvas.getContext("2d");
      if (!ctx) {
        return;
      }

      const width = this.mapCanvas.width;
      const height = this.mapCanvas.height;
      const worldSize = world?.worldSize || 256;
      const half = worldSize * 0.5;

      if (!this._cachedMapTerrain || this._cachedMapWorldRef !== world) {
        this._cachedMapTerrain = this._buildMapTerrainCache(world, width, height);
        this._cachedMapWorldRef = world;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(this._cachedMapTerrain, 0, 0);

      const toMapX = (wx) => ((wx + half) / worldSize) * width;
      const toMapY = (wz) => ((wz + half) / worldSize) * height;

      // Draw key landmarks
      const landmarkDefs = [
        { pt: world?.forgePoint, label: "Forge", kind: "settlement" },
        { pt: world?.storagePoint, label: "Store", kind: "settlement" },
        { pt: world?.longhousePoint || world?.housePosition, label: "Longhouse", kind: "settlement" },
        { pt: world?.arenaPoint || world?.workYardPoint, label: "Arena", kind: "settlement" },
        { pt: world?.fishingStandPoint || world?.harborCenter, label: "Harbor", kind: "settlement" },
        { pt: world?.bonfirePoint || world?.villageCenter, label: "Hearth", kind: "settlement" },
        { pt: world?.woodPoint, label: "Woods", kind: "resource" },
        { pt: world?.stonePoint, label: "Quarry", kind: "resource" },
        { pt: world?.sheepFieldPoint, label: "Sheep", kind: "resource" },
        { pt: world?.berryPoint || world?.berriesPoint || world?.gardenPoint, label: "Berries", kind: "resource" },
      ];

      ctx.font = "600 10px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      for (const lm of landmarkDefs) {
        if (!lm.pt) {
          continue;
        }
        const mx = toMapX(lm.pt.x);
        const my = toMapY(lm.pt.z);

        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = lm.kind === "settlement" ? "#e09648" : "#7bc47f";
        ctx.fill();
        ctx.strokeStyle = "#11161c";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = "rgba(10, 14, 18, 0.78)";
        ctx.fillText(lm.label, mx + 1, my - 7);
        ctx.fillStyle = "#f2eadb";
        ctx.fillText(lm.label, mx, my - 8);
      }

      // Draw Boat
      if (boatPos) {
        const bx = toMapX(boatPos.x);
        const by = toMapY(boatPos.z);
        ctx.save();
        ctx.translate(bx, by);
        ctx.fillStyle = "#67c2e8";
        ctx.strokeStyle = "#0b1922";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(5, 3);
        ctx.lineTo(0, 6);
        ctx.lineTo(-5, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Draw pulsing Golden Quest Waypoint Star
      if (waypoint) {
        const wx = toMapX(waypoint.x);
        const wy = toMapY(waypoint.z);
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);

        ctx.save();
        ctx.strokeStyle = `rgba(245, 185, 66, ${(0.35 + pulse * 0.5).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wx, wy, 9 + pulse * 6, 0, Math.PI * 2);
        ctx.stroke();

        // 4-point star
        ctx.translate(wx, wy);
        ctx.fillStyle = "#ffda75";
        ctx.strokeStyle = "#5c3608";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const r = i % 2 === 0 ? 8 : 3.2;
          const a = (i * Math.PI) / 4;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Draw Player Direction Arrow
      if (playerPos) {
        const px = toMapX(playerPos.x);
        const py = toMapY(playerPos.z);
        const yaw = Number.isFinite(playerYaw) ? playerYaw : 0;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const angle = Math.atan2(fz, fx);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#0b0f14";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-6, -5.5);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  namespace.HUD = HUD;
})(window.VikingGame = window.VikingGame || {});
