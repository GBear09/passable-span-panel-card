/**
 * Passable Span Panel Card
 * Version: 1.3.0
 * GitHub: https://github.com/GBear09/passable-span-panel-card
 * 
 * Sleek, universal Home Assistant custom dashboard card for visual breaker
 * panel representation, real-time energy monitoring, and priority management
 * of Span smart electrical panels.
 */

const CARD_VERSION = "1.3.0";

const LitElement = Object.getPrototypeOf(
  customElements.get("ha-panel-lovelace") ||
    customElements.get("hui-entities-card") ||
    customElements.get("hui-masonry-view") ||
    customElements.get("hc-main")
);
const html = LitElement.prototype.html;
const css = LitElement.prototype.css;

console.info(
  `%c PASSABLE-SPAN-PANEL-CARD %c v${CARD_VERSION} IS LOADED `,
  "color: white; background: #0284c7; font-weight: bold; padding: 2px 6px; border-radius: 4px 0 0 4px;",
  "color: #0284c7; background: #e0f2fe; font-weight: bold; padding: 2px 6px; border-radius: 0 4px 4px 0;"
);

class PassableSpanPanelCard extends LitElement {
  static getConfigElement() {
    return document.createElement("passable-span-panel-card-editor");
  }

  static getStubConfig() {
    return {
      title: "Span Panel",
      entity_keyword: "span_panel",
      power_summary_entity: "sensor.span_panel_power",
      grid_status_entity: "binary_sensor.power_grid_status",
      battery_threshold: 50,
    };
  }

  static get properties() {
    return {
      hass: {},
      config: {},
      _pendingBreakers: { state: true },
      _sortByPower: { state: true },
      _activePriorityMenu: { state: true },
    };
  }

  constructor() {
    super();
    this._pendingBreakers = new Set();
    this._sortByPower = false;
    this._activePriorityMenu = null;
    this._touchStartY = 0;
    this._touchCurrentY = 0;
    this._isDraggingSheet = false;
    this._handleOutsideClick = this._handleOutsideClick.bind(this);
    this._onSheetTouchStart = this._onSheetTouchStart.bind(this);
    this._onSheetTouchMove = this._onSheetTouchMove.bind(this);
    this._onSheetTouchEnd = this._onSheetTouchEnd.bind(this);
    this._onKeyDown = (ev) => {
      if (ev.key === "Escape" && this._activePriorityMenu) {
        this._closePriorityMenu();
      }
    };
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("click", this._handleOutsideClick);
    window.addEventListener("keydown", this._onKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("click", this._handleOutsideClick);
    window.removeEventListener("keydown", this._onKeyDown);
  }

  _handleOutsideClick() {
    if (this._activePriorityMenu) {
      this._closePriorityMenu();
    }
  }

  _closePriorityMenu() {
    this._activePriorityMenu = null;
    this._isDraggingSheet = false;
  }

  _onSheetTouchStart(e) {
    if (!e.touches || e.touches.length === 0) return;
    this._touchStartY = e.touches[0].clientY;
    this._touchCurrentY = e.touches[0].clientY;
    this._isDraggingSheet = true;
    const modal = this.shadowRoot?.querySelector(".bottom-sheet-modal");
    if (modal) {
      modal.style.transition = "none";
    }
  }

  _onSheetTouchMove(e) {
    if (!this._isDraggingSheet || !e.touches || e.touches.length === 0) return;
    this._touchCurrentY = e.touches[0].clientY;
    const deltaY = this._touchCurrentY - this._touchStartY;
    
    if (deltaY > 0) {
      if (e.cancelable) e.preventDefault();
      const modal = this.shadowRoot?.querySelector(".bottom-sheet-modal");
      if (modal) {
        modal.style.transform = `translateY(${deltaY}px)`;
      }
    }
  }

  _onSheetTouchEnd() {
    if (!this._isDraggingSheet) return;
    this._isDraggingSheet = false;
    const deltaY = this._touchCurrentY - this._touchStartY;
    const modal = this.shadowRoot?.querySelector(".bottom-sheet-modal");
    
    if (modal) {
      modal.style.transition = "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)";
      if (deltaY > 80) {
        modal.style.transform = "translateY(100%)";
        setTimeout(() => {
          this._closePriorityMenu();
        }, 200);
      } else {
        modal.style.transform = "translateY(0)";
      }
    }
  }

  _openPriorityMenu(e, breaker) {
    e.stopPropagation();
    this._fireHaptic("light");

    const priorityEntity = this._getEntity(breaker.priority_entity);
    const currentOption = priorityEntity.state !== "unavailable" ? priorityEntity.state : "never";
    const isMobile = window.innerWidth <= 768;

    if (this._activePriorityMenu && this._activePriorityMenu.entityId === breaker.priority_entity) {
      this._activePriorityMenu = null;
    } else {
      this._activePriorityMenu = {
        entityId: breaker.priority_entity,
        name: breaker.name,
        currentOption: currentOption,
        isMobile: isMobile,
      };
    }
  }

  setConfig(config) {
    if (!config.entity_keyword) {
      throw new Error(
        "You must define an 'entity_keyword' for auto-discovery."
      );
    }
    if (!config.power_summary_entity) {
      throw new Error(
        "You must define 'power_summary_entity' to display the header stats."
      );
    }
    this.config = config;
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return {
      columns: 12,
      min_columns: 6,
      rows: "auto",
      min_rows: 2,
    };
  }

  updated(changedProperties) {
    if (changedProperties.has("hass") && this._pendingBreakers.size > 0) {
      const oldHass = changedProperties.get("hass");
      if (!oldHass) return;

      const updatedPendingBreakers = new Set(this._pendingBreakers);
      let changed = false;

      for (const entityId of this._pendingBreakers) {
        if (
          oldHass.states[entityId]?.state !== this.hass.states[entityId]?.state
        ) {
          updatedPendingBreakers.delete(entityId);
          changed = true;
        }
      }

      if (changed) {
        this._pendingBreakers = updatedPendingBreakers;
      }
    }
  }

  _getEntity(entityId) {
    if (!entityId) return { state: "unavailable", attributes: {} };
    const state = this.hass.states[entityId];
    if (!state) {
      return { state: "unavailable", attributes: {} };
    }
    return state;
  }

  _parseTabs(tabsAttr) {
    if (!tabsAttr) return { start: null, span: 1, col: null, row: null, allTabs: [] };
    let nums = [];
    if (Array.isArray(tabsAttr)) {
      nums = tabsAttr.map(Number).filter((n) => !isNaN(n));
    } else if (typeof tabsAttr === "string") {
      const matches = tabsAttr.match(/\d+/g);
      if (matches) nums = matches.map(Number);
    }

    if (nums.length === 0)
      return { start: null, span: 1, col: null, row: null, allTabs: [] };

    nums.sort((a, b) => a - b);
    const start = nums[0];
    const span = nums.length;
    const col = start % 2 !== 0 ? 1 : 2;
    const row = Math.ceil(start / 2);

    return { start, span, col, row, allTabs: nums };
  }

  _findBreakers() {
    const keyword = this.config.entity_keyword;
    const powerSuffix = this.config.power_suffix || "_power";
    const prioritySuffix = this.config.priority_suffix || "_circuit_priority";
    const breakerSuffix = "_breaker";
    const consumedEnergySuffix = "_consumed_energy";

    const allEntities = Object.keys(this.hass.states);

    const powerSensors = allEntities.filter(
      (e) => e.startsWith(`sensor.${keyword}_`) && e.endsWith(powerSuffix)
    );

    const breakers = {};

    powerSensors.forEach((ps) => {
      if (ps.includes("feed_through")) return;

      const baseName = ps.substring(
        `sensor.${keyword}_`.length,
        ps.length - powerSuffix.length
      );

      const consumedEnergyEntityId = `sensor.${keyword}_${baseName}${consumedEnergySuffix}`;
      if (!allEntities.includes(consumedEnergyEntityId)) return;

      let ratingEntityStr = `sensor.${keyword}_${baseName}_breaker_rating`;
      let ratingEntity = allEntities.includes(ratingEntityStr) ? ratingEntityStr : null;

      if (!ratingEntity) {
        const evRatingStr = allEntities.find(e => e.startsWith(`sensor.${keyword}_`) && e.endsWith("drive_car_charger_breaker_rating"));
        if (evRatingStr) {
            ratingEntity = evRatingStr;
        }
      }

      if (!breakers[baseName]) {
        let formattedName = this._formatName(baseName);
        if (ratingEntity && ratingEntity.includes("drive_car_charger") && !formattedName.toLowerCase().includes("charger")) {
            formattedName += " (Car Charger)";
        }

        breakers[baseName] = {
          name: formattedName,
          power_entity: ps,
          rating_entity: ratingEntity,
        };
      }
    });

    Object.keys(breakers).forEach((nameKey) => {
      let switchEntityId = allEntities.find((e) =>
        e.startsWith(`switch.${keyword}_${nameKey}${breakerSuffix}`)
      );
      let priorityEntityId = allEntities.find((e) =>
        e.startsWith(`select.${keyword}_${nameKey}${prioritySuffix}`)
      );

      if (switchEntityId) {
        breakers[nameKey].switch_entity = switchEntityId;
        const switchState = this.hass.states[switchEntityId];
        if (switchState?.attributes?.friendly_name) {
          breakers[nameKey].name = switchState.attributes.friendly_name
            .replace(/\[Breaker\]/gi, "")
            .trim();
        }
      }

      if (priorityEntityId) {
        breakers[nameKey].priority_entity = priorityEntityId;
      }
    });

    return Object.values(breakers);
  }

  _formatName(name) {
    return name.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  }

  _changePriority(entity_id, option) {
    if (!entity_id) return;
    this._fireHaptic("medium");
    this.hass.callService("select", "select_option", {
      entity_id: entity_id,
      option: option,
    });
  }

  _toggleBreaker(entity_id) {
    this._fireHaptic("medium");
    this._pendingBreakers.add(entity_id);
    this.requestUpdate("_pendingBreakers");
    this.hass.callService("switch", "toggle", { entity_id });
  }

  _showMoreInfo(entityId) {
    if (!entityId) return;
    this._fireHaptic("light");
    const event = new Event("hass-more-info", {
      bubbles: true,
      composed: true,
    });
    event.detail = { entityId };
    this.dispatchEvent(event);
  }

  _fireHaptic(style = "light") {
    const event = new Event("haptic", { bubbles: true, composed: true });
    event.detail = style;
    this.dispatchEvent(event);
    if (navigator.vibrate) navigator.vibrate(15);
  }

  _getGridStatus() {
    const gridEntityId = this.config.grid_status_entity || "binary_sensor.power_grid_status";
    const entity = this._getEntity(gridEntityId);
    if (!entity || entity.state === "unavailable" || entity.state === "unknown") {
      return { isDown: false, entityId: gridEntityId, state: "on" };
    }
    const stateLower = (entity.state || "").toLowerCase();
    const isDown = ["off", "false", "offline", "down", "grid_off", "0"].includes(stateLower);
    return { isDown, entityId: gridEntityId, state: entity.state };
  }

  _getBatterySoc() {
    let socEntityId = this.config.battery_soc_entity;
    if (!socEntityId && this.config.entity_keyword) {
      const keyword = this.config.entity_keyword;
      const candidateIds = [
        `sensor.${keyword}_battery_percentage`,
        `sensor.${keyword}_battery_level`,
        `sensor.${keyword}_battery_soc`,
        `sensor.span_panel_battery_percentage`,
        `sensor.battery_level`,
      ];
      socEntityId = candidateIds.find((id) => this.hass.states[id] && this.hass.states[id].state !== "unavailable");
    }

    if (socEntityId && this.hass.states[socEntityId]) {
      const val = parseFloat(this.hass.states[socEntityId].state);
      if (!isNaN(val)) return { soc: val, entityId: socEntityId };
    }

    return { soc: 100, entityId: socEntityId || null };
  }

  _getCircuitOutageState(priorityState) {
    const gridInfo = this._getGridStatus();
    const batteryInfo = this._getBatterySoc();
    const threshold = parseFloat(
      this.config.battery_threshold !== undefined ? this.config.battery_threshold : 50
    );

    if (!gridInfo.isDown) {
      return {
        isGridDown: false,
        isShed: false,
        isPowered: true,
        badgeLabel: null,
        badgeClass: "",
        badgeIcon: "",
      };
    }

    if (priorityState === "never") {
      const isPowered = batteryInfo.soc > 0;
      return {
        isGridDown: true,
        isShed: !isPowered,
        isPowered: isPowered,
        badgeLabel: isPowered ? "Stays On (Powered)" : "Shed (No Battery)",
        badgeClass: isPowered ? "outage-stays-on-powered" : "outage-shed",
        badgeIcon: isPowered ? "mdi:shield-check" : "mdi:shield-off",
      };
    } else if (priorityState === "soc_threshold") {
      const isPowered = batteryInfo.soc > threshold;
      return {
        isGridDown: true,
        isShed: !isPowered,
        isPowered: isPowered,
        badgeLabel: isPowered
          ? `Until Battery (${batteryInfo.soc.toFixed(0)}% > ${threshold}%)`
          : `Shed (Battery ≤ ${threshold}%)`,
        badgeClass: isPowered ? "outage-until-battery-powered" : "outage-until-battery-shed",
        badgeIcon: isPowered ? "mdi:battery-charging-60" : "mdi:battery-alert",
      };
    } else {
      return {
        isGridDown: true,
        isShed: true,
        isPowered: false,
        badgeLabel: "Shed (Turns Off)",
        badgeClass: "outage-turns-off-shed",
        badgeIcon: "mdi:flash-off",
      };
    }
  }

  _renderBreaker(breaker) {
    const switchEntity = this._getEntity(breaker.switch_entity);
    const powerEntity = this._getEntity(breaker.power_entity);
    const priorityEntity = this._getEntity(breaker.priority_entity);
    const ratingEntity = this._getEntity(breaker.rating_entity);

    let powerVal =
      powerEntity.state !== "unavailable" ? parseFloat(powerEntity.state) : 0;
    const powerStr = isNaN(powerVal) ? "--" : powerVal.toFixed(0);

    const hasSwitch = !!breaker.switch_entity;
    const hasValidSwitch = hasSwitch && switchEntity.state !== "unavailable" && switchEntity.state !== "unknown";
    const isLocked = !hasValidSwitch;
    
    const priorityState = priorityEntity.state !== "unavailable" ? priorityEntity.state : "N/A";
    const outageState = this._getCircuitOutageState(priorityState);

    let isOn = isLocked || switchEntity.state === "on" || (!isNaN(powerVal) && powerVal >= 1);
    if (outageState.isGridDown && outageState.isShed) {
      isOn = false;
    }

    const isPending = hasSwitch ? this._pendingBreakers.has(breaker.switch_entity) : false;

    const ratedAmps =
      ratingEntity.state !== "unavailable" && ratingEntity.state
        ? parseFloat(ratingEntity.state).toFixed(0)
        : "--";
    const voltageAttr = ratingEntity.attributes?.voltage;
    const tabData = this._parseTabs(ratingEntity.attributes?.tabs);
    
    const vNum = parseFloat(voltageAttr) || (tabData.span > 1 ? 240 : 120);
    const voltageStr = voltageAttr ? `${voltageAttr}` : `${vNum}`;
    
    let currentA = "--";
    if (breaker.rating_entity) {
        const explicitCurrentStr = breaker.rating_entity.replace("_breaker_rating", "_current");
        if (this.hass.states[explicitCurrentStr] && this.hass.states[explicitCurrentStr].state !== "unavailable") {
            currentA = parseFloat(this.hass.states[explicitCurrentStr].state).toFixed(1);
        }
    }
    if (currentA === "--" && !isNaN(powerVal)) {
        currentA = (powerVal / vNum).toFixed(1);
    }

    const priorityLabels = {
      never: "Stays On",
      soc_threshold: "Until Battery",
      off_grid: "Turns Off",
    };
    const currentLabel = priorityLabels[priorityState] || priorityState;
    const isMenuOpen = this._activePriorityMenu?.entityId === breaker.priority_entity;

    const priorityEl =
      breaker.priority_entity && priorityState !== "N/A"
        ? html`
            <div
              class="priority-btn ${priorityState} ${isMenuOpen ? "active" : ""}"
              @click=${(e) => this._openPriorityMenu(e, breaker)}
              title="Change Priority"
            >
              <ha-ripple></ha-ripple>
              <span>${currentLabel}</span>
              <ha-icon icon="mdi:chevron-down" class="dropdown-arrow"></ha-icon>

              ${isMenuOpen && !this._activePriorityMenu.isMobile
                ? this._renderDesktopPopover(breaker)
                : html``}
            </div>
          `
        : html`<div class="priority-btn disabled">N/A</div>`;

    const isPanelMode = !this._sortByPower && tabData.start !== null;
    const gridCol = isPanelMode ? (tabData.col === 2 ? 3 : 2) : "auto";
    const layoutStyle = isPanelMode
      ? `grid-column: ${gridCol}; grid-row: ${tabData.row} / span ${tabData.span};`
      : ``;
      
    const colClass = isPanelMode
      ? tabData.col === 2
        ? "col-2"
        : "col-1"
      : "col-list";

    const outageBadge = outageState.isGridDown
      ? html`
          <div class="outage-badge ${outageState.badgeClass}" title="${outageState.badgeLabel}">
            <ha-icon icon="${outageState.badgeIcon}"></ha-icon>
            <span>${outageState.badgeLabel}</span>
          </div>
        `
      : html``;

    return html`
      <div
        class="breaker-box ${colClass} ${isPending ? "pending" : ""} ${isMenuOpen ? "active-menu" : ""} ${outageState.isGridDown ? "off-grid-mode" : ""} ${outageState.isShed ? "is-shed" : "is-powered"}"
        style="${layoutStyle}"
        @click=${() => this._showMoreInfo(breaker.power_entity)}
      >
        <ha-ripple></ha-ripple>
        <div
          class="breaker-switch-area ${isLocked ? 'locked' : ''}"
          @click=${(e) => {
            if (!isLocked && !isPending) {
              e.stopPropagation();
              this._toggleBreaker(breaker.switch_entity);
            }
          }}
        >
          <ha-ripple></ha-ripple>
          <div class="breaker-track ${isOn ? "on" : "off"} ${outageState.isShed ? "shed-track" : ""}">
            <div
              class="breaker-handle ${isOn ? "on" : "off"} ${isLocked ? "locked" : ""}"
              title=${isLocked ? "Circuit locked on by Span" : ""}
            >
              ${ratedAmps}
            </div>
          </div>
        </div>

        <div class="breaker-content">
          <div class="breaker-header">
            <span class="breaker-name" title="${breaker.name}"
              >${breaker.name}</span
            >
            ${priorityEl}
          </div>
          ${outageBadge}
          <div class="breaker-metrics">
            <div class="metric" title="Power">
              <ha-icon icon="mdi:lightning-bolt"></ha-icon>${powerStr}W
            </div>
            <div class="metric" title="Current">
              <ha-icon icon="mdi:current-ac"></ha-icon>${currentA}A
            </div>
            <div class="metric" title="Voltage">
              <ha-icon icon="mdi:sine-wave"></ha-icon>${voltageStr}V
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _getPriorityOptions() {
    return [
      {
        id: "never",
        label: "Stays On",
        description: "Circuit remains powered during grid outages",
        icon: "mdi:shield-check",
        colorClass: "never",
      },
      {
        id: "soc_threshold",
        label: "Until Battery",
        description: "Shed circuit when battery drops to target level",
        icon: "mdi:battery-alert",
        colorClass: "soc_threshold",
      },
      {
        id: "off_grid",
        label: "Turns Off",
        description: "Shed circuit immediately when grid fails",
        icon: "mdi:flash-off",
        colorClass: "off_grid",
      },
    ];
  }

  _renderDesktopPopover(breaker) {
    const options = this._getPriorityOptions();
    const currentOption = this._activePriorityMenu.currentOption;

    return html`
      <div class="popover-dropdown" @click=${(e) => e.stopPropagation()}>
        ${options.map((opt) => {
          const isSelected = currentOption === opt.id;
          return html`
            <div
              class="popover-item ${opt.colorClass} ${isSelected ? "selected" : ""}"
              @click=${(e) => {
                e.stopPropagation();
                this._changePriority(breaker.priority_entity, opt.id);
                this._closePriorityMenu();
              }}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon=${opt.icon} class="popover-icon ${opt.colorClass}"></ha-icon>
              <span class="popover-label">${opt.label}</span>
              ${isSelected
                ? html`<ha-icon icon="mdi:check" class="check-icon"></ha-icon>`
                : html``}
            </div>
          `;
        })}
      </div>
    `;
  }

  _renderMobileBottomSheet() {
    if (!this._activePriorityMenu || !this._activePriorityMenu.isMobile) return html``;

    const { entityId, name, currentOption } = this._activePriorityMenu;
    const options = this._getPriorityOptions();

    return html`
      <div
        class="bottom-sheet-backdrop"
        @click=${this._closePriorityMenu}
        @touchmove=${(e) => { if (e.cancelable) e.preventDefault(); }}
      >
        <div
          class="bottom-sheet-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Off-Grid Circuit Priority"
          @click=${(e) => e.stopPropagation()}
          @touchstart=${this._onSheetTouchStart}
          @touchmove=${this._onSheetTouchMove}
          @touchend=${this._onSheetTouchEnd}
        >
          <div class="sheet-handle" @click=${this._closePriorityMenu}></div>
          <div class="sheet-header">
            <button
              type="button"
              class="close-button"
              @click=${this._closePriorityMenu}
              aria-label="Close"
              title="Close"
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:close"></ha-icon>
            </button>
            <div class="sheet-header-text">
              <div class="sheet-title">Off-Grid Circuit Priority</div>
              <div class="sheet-subtitle">${name}</div>
            </div>
          </div>
          <div class="sheet-options">
            ${options.map((opt) => {
              const isSelected = currentOption === opt.id;
              return html`
                <div
                  class="sheet-option-row ${opt.colorClass} ${isSelected ? "selected" : ""}"
                  @click=${() => {
                    this._changePriority(entityId, opt.id);
                    this._closePriorityMenu();
                  }}
                >
                  <ha-ripple></ha-ripple>
                  <div class="sheet-icon-wrapper ${opt.colorClass}">
                    <ha-icon icon=${opt.icon}></ha-icon>
                  </div>
                  <div class="sheet-option-text">
                    <div class="sheet-option-label">${opt.label}</div>
                    <div class="sheet-option-desc">${opt.description}</div>
                  </div>
                  ${isSelected
                    ? html`<ha-icon icon="mdi:check-circle" class="sheet-check-icon"></ha-icon>`
                    : html``}
                </div>
              `;
            })}
          </div>
        </div>
      </div>
    `;
  }

  render() {
    if (!this.hass || !this.config) return html``;

    let allBreakers = this._findBreakers();
    const occupiedTabs = new Set();
    const maxTabs = 32;

    const gridStatus = this._getGridStatus();
    const batteryStatus = this._getBatterySoc();
    const batteryThreshold = parseFloat(
      this.config.battery_threshold !== undefined ? this.config.battery_threshold : 50
    );

    let poweredCount = 0;
    let shedCount = 0;

    allBreakers.forEach((b) => {
      const priorityEntity = this._getEntity(b.priority_entity);
      const prioState = priorityEntity.state !== "unavailable" ? priorityEntity.state : "N/A";
      const outState = this._getCircuitOutageState(prioState);
      if (outState.isShed) {
        shedCount++;
      } else {
        poweredCount++;
      }
    });

    if (this._sortByPower) {
      allBreakers.sort((a, b) => {
        const powerA = parseFloat(this._getEntity(a.power_entity).state) || 0;
        const powerB = parseFloat(this._getEntity(b.power_entity).state) || 0;
        return powerB - powerA;
      });
    } else {
      allBreakers.sort((a, b) => {
        const ratingA = this._getEntity(a.rating_entity);
        const ratingB = this._getEntity(b.rating_entity);
        const tabA = this._parseTabs(ratingA?.attributes?.tabs).start || 999;
        const tabB = this._parseTabs(ratingB?.attributes?.tabs).start || 999;
        return tabA - tabB;
      });
      
      allBreakers.forEach(b => {
          const ratingEntity = this._getEntity(b.rating_entity);
          const tabData = this._parseTabs(ratingEntity?.attributes?.tabs);
          if (tabData.allTabs && tabData.allTabs.length > 0) {
              tabData.allTabs.forEach(t => occupiedTabs.add(t));
          }
      });
    }

    const currentPower = this._getEntity(this.config.power_summary_entity);
    const totalW =
      currentPower.state !== "unavailable"
        ? parseFloat(currentPower.state).toFixed(0)
        : "--";
    const voltage = currentPower.attributes?.voltage || "--";
    const amperage = currentPower.attributes?.amperage || "--";

    const panelElements = [];

    if (!this._sortByPower) {
        panelElements.push(html`<div class="busbar"></div>`);
        
        for (let r = 1; r <= (maxTabs / 2); r++) {
            panelElements.push(html`<div class="tab-number left" style="grid-column: 1; grid-row: ${r};">${r*2 - 1}</div>`);
            panelElements.push(html`<div class="tab-number right" style="grid-column: 4; grid-row: ${r};">${r*2}</div>`);
        }
        
        for (let i = 1; i <= maxTabs; i++) {
            if (!occupiedTabs.has(i)) {
                const col = i % 2 !== 0 ? 2 : 3;
                const row = Math.ceil(i / 2);
                panelElements.push(html`
                  <div class="breaker-box empty" style="grid-column: ${col}; grid-row: ${row};">
                      <div class="empty-text">Empty</div>
                  </div>
                `);
            }
        }
    }

    panelElements.push(...allBreakers.map((breaker) => this._renderBreaker(breaker)));

    const outageBanner = gridStatus.isDown
      ? html`
          <div class="outage-banner">
            <div class="outage-banner-icon">
              <ha-icon icon="mdi:lightning-bolt-off"></ha-icon>
            </div>
            <div class="outage-banner-content">
              <div class="outage-banner-title">⚡ POWER OUTAGE - OFF-GRID BATTERY BACKUP ACTIVE</div>
              <div class="outage-banner-sub">
                ${batteryStatus.entityId ? `Battery Charge: ${batteryStatus.soc.toFixed(0)}%` : `Battery Backup Active`} 
                (Cutoff Threshold: ${batteryThreshold}%) &bull; 
                <span class="outage-count-powered">${poweredCount} Powered</span> &bull; 
                <span class="outage-count-shed">${shedCount} Shed</span>
              </div>
            </div>
          </div>
        `
      : html``;

    const gridChip = gridStatus.isDown
      ? html`
          <div class="status-chip grid-down pulse-alert" title="Power Grid is OFF (Grid Status: ${gridStatus.entityId})">
            <ha-icon icon="mdi:transmission-tower-off" style="--mdc-icon-size: 13px; margin-right: 4px;"></ha-icon>
            GRID DOWN
          </div>
        `
      : html`
          <div class="status-chip grid-online" title="Power Grid is ON (Grid Status: ${gridStatus.entityId})">
            <ha-icon icon="mdi:transmission-tower" style="--mdc-icon-size: 13px; margin-right: 4px;"></ha-icon>
            GRID ONLINE
          </div>
        `;

    return html`
      <ha-card class="${gridStatus.isDown ? "grid-outage-active" : ""}">
        <div class="header" @click=${() => this._showMoreInfo(this.config.power_summary_entity)} style="cursor: pointer;">
          <div class="header-left">
            <h1 class="title">
              <ha-icon
                icon="mdi:flash"
                style="margin-right:8px; color: var(--primary-color);"
              ></ha-icon>
              ${this.config.title || "Span Panel"}
            </h1>
            <p class="subtitle">Real-time Energy Monitoring</p>
          </div>
          <div class="header-right">
             ${gridChip}
             <div class="status-chip active" title="Total Power">
                ${totalW} W
             </div>
             <div class="status-chip info" title="Voltage">
                ${voltage} V
             </div>
             <div class="status-chip warning" title="Amperage">
                ${amperage} A
             </div>
          </div>
        </div>

        <div class="card-content">
          ${outageBanner}

          <div class="list-header">
            <span class="list-title">Circuit Panel</span>
            <div
              class="sort-btn ${this._sortByPower ? "active" : ""}"
              @click=${() => {
                this._fireHaptic("light");
                this._sortByPower = !this._sortByPower;
              }}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:sort-variant"></ha-icon>
              ${this._sortByPower ? "By Power" : "Panel View"}
            </div>
          </div>

          <div
            class="panel-container ${this._sortByPower
              ? "list-mode"
              : "grid-mode"}"
          >
            ${panelElements}
          </div>
        </div>

        ${this._renderMobileBottomSheet()}
      </ha-card>
    `;
  }

  static get styles() {
    return css`
      :host {
        display: block;
        width: 100%;
        font-family: var(--ha-font-family-body, var(--font-family, inherit));

        /* Material 3 Expressive Surface Hierarchy (Nerwyn Material You v5 + HA fallbacks) */
        --m3-surface-low: var(--md-sys-color-surface-container-low, var(--card-background-color, #fff));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-surface-high: var(--md-sys-color-surface-container-high, rgba(128, 128, 128, 0.12));
        --m3-surface-highest: var(--md-sys-color-surface-container-highest, rgba(128, 128, 128, 0.16));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));

        /* Material 3 Accent Roles */
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-on-primary: var(--md-sys-color-on-primary, var(--text-primary-color, #fff));
        --m3-primary-container: var(--md-sys-color-primary-container, color-mix(in srgb, var(--m3-primary) 18%, transparent));
        --m3-on-primary-container: var(--md-sys-color-on-primary-container, var(--m3-primary));
        --m3-secondary-container: var(--md-sys-color-secondary-container, color-mix(in srgb, var(--m3-primary) 14%, var(--m3-surface-high)));
        --m3-on-secondary-container: var(--md-sys-color-on-secondary-container, var(--m3-on-surface));
        --m3-tertiary: var(--md-sys-color-tertiary, #9333ea);
        --m3-tertiary-container: var(--md-sys-color-tertiary-container, color-mix(in srgb, var(--m3-tertiary) 18%, transparent));
        --m3-on-tertiary-container: var(--md-sys-color-on-tertiary-container, var(--m3-tertiary));
        --m3-error: var(--md-sys-color-error, var(--error-color, #dc2626));
        --m3-error-container: var(--md-sys-color-error-container, color-mix(in srgb, var(--m3-error) 18%, transparent));
        --m3-on-error-container: var(--md-sys-color-on-error-container, var(--m3-error));

        /* Harmonized Semantic Colors */
        --m3-good: var(--success-color, #16a34a);
        --m3-warn: var(--warning-color, #d97706);
        --m3-danger: var(--error-color, #dc2626);
        --m3-info: var(--info-color, #0284c7);

        /* Material 3 Expressive Shape Scale */
        --m3-radius-card: var(--ha-card-border-radius, var(--md-sys-shape-corner-extra-large, 28px));
        --m3-radius-inner: clamp(16px, calc(var(--ha-card-border-radius, 28px) - 8px), 20px);
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-radius-md: var(--md-sys-shape-corner-medium, 12px);
        --m3-radius-sm: var(--md-sys-shape-corner-small, 8px);
        --m3-radius-full: var(--md-sys-shape-corner-full, 9999px);

        /* Material 3 Expressive Spring Motion */
        --m3-spatial-fast: var(--md-sys-motion-expressive-spatial-fast, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
        --m3-spatial-default: var(--md-sys-motion-expressive-spatial-default, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
        --m3-effects-fast: var(--md-sys-motion-expressive-effects-fast, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
        --m3-effects-default: var(--md-sys-motion-expressive-effects-default, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));

        /* State Layers & Focus */
        --m3-state-hover: color-mix(in srgb, var(--m3-on-surface) 8%, transparent);
        --m3-state-press: color-mix(in srgb, var(--m3-on-surface) 12%, transparent);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }

      button:focus-visible,
      .sort-btn:focus-visible,
      .priority-btn:focus-visible,
      .breaker-switch-area:focus-visible,
      .popover-item:focus-visible,
      .sheet-option-row:focus-visible {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
      }

      ha-card {
        border-radius: var(--m3-radius-card);
        background: var(--ha-card-background, var(--m3-surface-low));
        box-shadow: var(--ha-card-box-shadow, var(--md-sys-elevation-level1, 0 2px 4px rgba(0, 0, 0, 0.1)));
        overflow: hidden;
        color: var(--m3-on-surface);
        position: relative;
        z-index: 1;
        isolation: isolate;
      }

      /* HEADER */
      .header {
        padding: 16px 16px 14px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        border-bottom: 1px solid var(--m3-outline-variant);
        margin-bottom: 16px;
        flex-shrink: 0;
      }
      .header-left {
        display: flex;
        flex-direction: column;
      }
      .title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-emphasized-headline-small-size, 22px);
        font-weight: var(--md-sys-typescale-emphasized-headline-small-weight, 600);
        line-height: var(--md-sys-typescale-headline-small-line-height, 28px);
        letter-spacing: var(--md-sys-typescale-headline-small-tracking, -0.01em);
        margin: 0;
        display: flex;
        align-items: center;
        color: var(--m3-on-surface);
      }
      .subtitle {
        color: var(--m3-on-surface-variant);
        font-size: var(--md-sys-typescale-body-medium-size, 14px);
        line-height: var(--md-sys-typescale-body-medium-line-height, 20px);
        margin-top: 4px;
        margin-bottom: 0;
      }
      
      .header-right {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .status-chip {
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        padding: 3px 9px;
        border-radius: var(--m3-radius-full);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        display: flex;
        align-items: center;
        margin-left: 6px;
        margin-top: 4px;
      }
      .status-chip.active {
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
      }
      .status-chip.info {
        background: color-mix(in srgb, var(--m3-info) 16%, transparent);
        color: var(--m3-info);
      }
      .status-chip.warning {
        background: color-mix(in srgb, var(--m3-warn) 16%, transparent);
        color: var(--m3-warn);
      }
      .status-chip.grid-online {
        background: color-mix(in srgb, var(--m3-good) 16%, transparent);
        color: var(--m3-good);
      }
      .status-chip.grid-down {
        background: color-mix(in srgb, var(--m3-danger) 18%, transparent);
        color: var(--m3-danger);
        border: 1px solid color-mix(in srgb, var(--m3-danger) 40%, transparent);
      }
      @keyframes alertPulse {
        0% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.8; transform: scale(0.98); }
        100% { opacity: 1; transform: scale(1); }
      }
      .pulse-alert {
        animation: alertPulse 2.5s infinite ease-in-out;
      }
      .outage-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        background: linear-gradient(135deg, color-mix(in srgb, var(--m3-danger) 14%, transparent) 0%, color-mix(in srgb, var(--m3-warn) 14%, transparent) 100%);
        border: 1px solid color-mix(in srgb, var(--m3-danger) 35%, transparent);
        border-radius: var(--m3-radius-md);
        padding: 10px 14px;
        margin-bottom: 14px;
        animation: alertPulse 3s infinite ease-in-out;
      }
      .outage-banner-icon {
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-danger) 20%, transparent);
        color: var(--m3-danger);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .outage-banner-icon ha-icon {
        --mdc-icon-size: 20px;
      }
      .outage-banner-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .outage-banner-title {
        font-weight: 700;
        font-size: 0.85em;
        color: var(--m3-danger);
        letter-spacing: 0.03em;
      }
      .outage-banner-sub {
        font-size: 0.78em;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
      }
      .outage-count-powered {
        color: var(--m3-good);
        font-weight: 600;
      }
      .outage-count-shed {
        color: var(--m3-danger);
        font-weight: 600;
      }

      /* BREAKER OUTAGE BADGES & SHED STYLING */
      .outage-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.7em;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: var(--m3-radius-full);
        margin-bottom: 4px;
        width: fit-content;
        letter-spacing: 0.02em;
        user-select: none;
        font-variant-numeric: tabular-nums;
      }
      .outage-badge ha-icon {
        --mdc-icon-size: 12px;
      }
      .outage-badge.outage-stays-on-powered {
        background: color-mix(in srgb, var(--m3-good) 16%, transparent);
        color: var(--m3-good);
        border: 1px solid color-mix(in srgb, var(--m3-good) 32%, transparent);
      }
      .outage-badge.outage-until-battery-powered {
        background: color-mix(in srgb, var(--m3-warn) 16%, transparent);
        color: var(--m3-warn);
        border: 1px solid color-mix(in srgb, var(--m3-warn) 32%, transparent);
      }
      .outage-badge.outage-until-battery-shed,
      .outage-badge.outage-turns-off-shed,
      .outage-badge.outage-shed {
        background: color-mix(in srgb, var(--m3-danger) 16%, transparent);
        color: var(--m3-danger);
        border: 1px solid color-mix(in srgb, var(--m3-danger) 32%, transparent);
      }

      .breaker-box.off-grid-mode.is-shed {
        opacity: 0.72;
        background: var(--m3-surface);
        border: 1px dashed color-mix(in srgb, var(--m3-danger) 42%, transparent);
      }
      .breaker-track.shed-track {
        background: #2a1515 !important;
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.8), inset 0 0 0 1px #4a1e1e !important;
      }

      .card-content {
        padding: 0 16px 16px;
        overflow: visible !important;
      }

      /* LIST HEADER */
      .list-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 12px;
        padding: 0 4px;
      }
      .list-title {
        font-size: var(--md-sys-typescale-label-medium-size, 0.85em);
        font-weight: 700;
        color: var(--m3-on-surface-variant);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .sort-btn {
        position: relative;
        overflow: hidden;
        min-height: 36px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8em;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        padding: 6px 12px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        transition: background var(--m3-effects-fast), color var(--m3-effects-fast), border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
        user-select: none;
      }
      .sort-btn:hover {
        background: var(--m3-surface-highest);
        color: var(--m3-on-surface);
      }
      .sort-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .sort-btn.active {
        color: var(--m3-on-secondary-container);
        background: var(--m3-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 38%, transparent);
      }
      .sort-btn ha-icon {
        --mdc-icon-size: 16px;
      }

      /* PANEL CONTAINER */
      .panel-container.grid-mode,
      .panel-container.list-mode {
        overflow: visible !important;
      }

      .panel-container.grid-mode {
        display: grid;
        grid-template-columns: 20px minmax(0, 1fr) minmax(0, 1fr) 20px;
        grid-auto-rows: minmax(70px, auto);
        gap: 6px 8px;
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        padding: 16px;
        border-radius: var(--m3-radius-inner);
        position: relative;
        box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.08);
        box-sizing: border-box;
        width: 100%;
        max-width: 100%;
      }
      .busbar {
        position: absolute;
        top: 16px;
        bottom: 16px;
        left: 50%;
        width: 8px;
        background: linear-gradient(to right, #555, #222, #555);
        transform: translateX(-50%);
        border-radius: 4px;
        z-index: 0;
        box-shadow: 0 0 4px rgba(0, 0, 0, 0.45);
      }
      .panel-container.list-mode {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      /* BREAKER BOX & TABS */
      .tab-number {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface-variant);
      }
      
      .breaker-box {
        display: flex;
        background: var(--m3-surface-low);
        color: var(--m3-on-surface);
        border-radius: var(--m3-radius-sm);
        box-shadow: var(--md-sys-elevation-level1, 0 2px 5px rgba(0, 0, 0, 0.08));
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 60%, transparent);
        position: relative;
        z-index: 1;
        cursor: pointer;
        transition: transform var(--m3-spatial-fast), box-shadow var(--m3-effects-fast);
        width: 100%;
        max-width: 100%;
        min-width: 0;
        box-sizing: border-box;
        overflow: hidden;
      }

      /* Z-INDEX ELEVATION FOR ACTIVE POPOVER MENU */
      .breaker-box.active-menu {
        z-index: 1000 !important;
        overflow: visible !important;
      }
      .breaker-box.active-menu .breaker-content {
        z-index: 1001 !important;
        overflow: visible !important;
      }
      .breaker-box.active-menu .breaker-header {
        z-index: 1002 !important;
        overflow: visible !important;
      }

      .breaker-box:not(.empty):hover {
        transform: translateY(-1px);
        box-shadow: var(--md-sys-elevation-level2, 0 4px 10px rgba(0, 0, 0, 0.14));
      }
      @keyframes pulse-border {
        0% { border-color: var(--m3-warn); }
        50% { border-color: transparent; }
        100% { border-color: var(--m3-warn); }
      }
      .breaker-box.pending {
        animation: pulse-border 1.5s infinite;
        border-width: 2px;
      }
      
      /* Empty Tab Styles */
      .breaker-box.empty {
        background: transparent;
        border: 2px dashed var(--m3-outline-variant);
        box-shadow: none;
        align-items: center;
        justify-content: center;
        cursor: default;
      }
      .breaker-box.empty .empty-text {
        color: var(--m3-on-surface-variant);
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }

      /* Handle Orientation Physics */
      .breaker-box.col-1 {
        flex-direction: row-reverse;
      }
      .breaker-box.col-2 {
        flex-direction: row;
      }
      .breaker-box.col-list {
        flex-direction: row;
      }

      .breaker-content {
        display: flex;
        flex-direction: column;
        justify-content: center;
        flex-grow: 1;
        padding: 10px 12px;
        min-width: 0;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
        background: inherit;
        overflow: hidden;
      }
      .col-1 .breaker-content { border-radius: var(--m3-radius-sm) 0 0 var(--m3-radius-sm); }
      .col-2 .breaker-content { border-radius: 0 var(--m3-radius-sm) var(--m3-radius-sm) 0; }

      .breaker-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 6px;
        gap: 8px;
        min-width: 0;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
        position: relative;
        overflow: visible;
      }
      .breaker-name {
        font-weight: 600;
        font-size: 0.95em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
        flex-shrink: 1;
        color: var(--m3-on-surface);
      }

      /* BREAKER HANDLE & TRACK (Hardware Switch Metaphor) */
      .breaker-switch-area {
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 16px;
        background: #1e1e1e;
        cursor: pointer;
        flex-shrink: 0;
      }
      .breaker-switch-area.locked {
        cursor: not-allowed;
      }
      .col-1 .breaker-switch-area { border-radius: 0 var(--m3-radius-sm) var(--m3-radius-sm) 0; border-left: 1px solid #111; }
      .col-2 .breaker-switch-area { border-radius: var(--m3-radius-sm) 0 0 var(--m3-radius-sm); border-right: 1px solid #111; }
      .col-list .breaker-switch-area { border-radius: var(--m3-radius-sm) 0 0 var(--m3-radius-sm); }

      .breaker-track {
        width: 48px;
        height: 28px;
        background: #000;
        border-radius: 4px;
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.8), inset 0 0 0 1px #333;
        position: relative;
        display: flex;
        align-items: center;
        transition: background-color var(--m3-effects-default);
      }
      
      .breaker-track.off {
        background: #3a1111;
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.8), inset 0 0 0 1px #5a1a1a;
      }

      .breaker-handle {
        width: 24px;
        height: 24px;
        background: linear-gradient(180deg, #333 0%, #111 100%);
        border-radius: 3px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 4px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.2);
        color: #fff;
        font-size: 11px;
        font-weight: bold;
        position: absolute;
        transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      }
      .breaker-handle.locked {
        opacity: 0.8;
      }

      .col-1 .breaker-handle { transform: translateX(2px); }
      .col-1 .breaker-handle.on { transform: translateX(22px); }

      .col-2 .breaker-handle { transform: translateX(22px); }
      .col-2 .breaker-handle.on { transform: translateX(2px); }

      .col-list .breaker-handle { transform: translateX(2px); }
      .col-list .breaker-handle.on { transform: translateX(22px); }
      .col-list .breaker-handle.on.locked { color: #81c784; }

      .breaker-handle.off {
        color: #ff8a80;
        border-bottom: 2px solid #d32f2f;
      }

      /* METRICS */
      .breaker-metrics {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 10px;
        font-size: 0.8em;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface-variant);
      }
      .metric {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .metric ha-icon {
        --mdc-icon-size: 14px;
        opacity: 0.8;
      }

      /* PRIORITY BUTTON (M3E HYBRID TRIGGER) */
      .priority-btn {
        font-size: 0.72em;
        font-weight: 700;
        min-height: 32px;
        box-sizing: border-box;
        padding: 4px 10px;
        border-radius: var(--m3-radius-full);
        text-transform: uppercase;
        letter-spacing: 0.04em;
        border: 1px solid transparent;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 4px;
        position: relative;
        flex-shrink: 0;
        transition: background var(--m3-effects-fast), border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
        user-select: none;
      }
      .priority-btn:not(.active) {
        overflow: hidden;
      }
      .priority-btn:hover {
        filter: brightness(1.06);
        transform: scale(1.02);
      }
      .priority-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .priority-btn.never {
        background-color: color-mix(in srgb, var(--m3-good) 16%, transparent);
        color: var(--m3-good);
        border-color: color-mix(in srgb, var(--m3-good) 38%, transparent);
      }
      .priority-btn.soc_threshold {
        background-color: color-mix(in srgb, var(--m3-warn) 16%, transparent);
        color: var(--m3-warn);
        border-color: color-mix(in srgb, var(--m3-warn) 38%, transparent);
      }
      .priority-btn.off_grid {
        background-color: color-mix(in srgb, var(--m3-danger) 16%, transparent);
        color: var(--m3-danger);
        border-color: color-mix(in srgb, var(--m3-danger) 38%, transparent);
      }
      .priority-btn.disabled {
        background-color: var(--m3-surface-high);
        color: var(--m3-on-surface-variant);
        cursor: not-allowed;
        border-color: transparent;
      }
      .priority-btn.active {
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--m3-primary) 28%, transparent);
        z-index: 1005 !important;
      }
      .dropdown-arrow {
        --mdc-icon-size: 14px;
        transition: transform var(--m3-effects-default);
      }
      .priority-btn.active .dropdown-arrow {
        transform: rotate(180deg);
      }

      /* DESKTOP POPOVER DROPDOWN */
      .popover-dropdown {
        position: absolute;
        top: calc(100% + 6px);
        right: 0;
        z-index: 9999 !important;
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        border: 1px solid var(--m3-outline-variant);
        border-radius: var(--m3-radius-lg);
        box-shadow: var(--md-sys-elevation-level3, 0 8px 24px rgba(0, 0, 0, 0.24));
        padding: 6px;
        min-width: 170px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        animation: popoverFadeIn var(--m3-effects-default);
      }
      @keyframes popoverFadeIn {
        from {
          opacity: 0;
          transform: translateY(-6px) scale(0.96);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
      .popover-item {
        position: relative;
        overflow: hidden;
        min-height: 36px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: var(--m3-radius-sm);
        font-size: 0.85em;
        font-weight: 600;
        color: var(--m3-on-surface);
        cursor: pointer;
        transition: background-color var(--m3-effects-fast), transform var(--m3-spatial-fast);
      }
      .popover-item:hover {
        background: var(--m3-state-hover);
      }
      .popover-item:active {
        background: var(--m3-state-press);
        transform: scale(0.98);
      }
      .popover-item.selected {
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
      }
      .popover-icon {
        --mdc-icon-size: 16px;
      }
      .popover-icon.never { color: var(--m3-good); }
      .popover-icon.soc_threshold { color: var(--m3-warn); }
      .popover-icon.off_grid { color: var(--m3-danger); }
      .popover-label {
        flex-grow: 1;
        white-space: nowrap;
      }
      .check-icon {
        --mdc-icon-size: 14px;
        color: var(--m3-primary);
      }

      /* MOBILE BOTTOM SHEET MODAL */
      .bottom-sheet-backdrop {
        position: fixed;
        top: 0;
        left: 0;
        width: 100vw;
        height: 100vh;
        z-index: 10000;
        background: rgba(0, 0, 0, 0.56);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        animation: backdropFade var(--m3-effects-fast);
        touch-action: none;
        overscroll-behavior: contain;
      }
      @keyframes backdropFade {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      .bottom-sheet-modal {
        width: 100%;
        max-width: 500px;
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        border-radius: var(--m3-radius-card) var(--m3-radius-card) 0 0;
        border-top: 1px solid var(--m3-outline-variant);
        padding: 12px 18px 24px;
        box-shadow: var(--md-sys-elevation-level3, 0 -8px 32px rgba(0, 0, 0, 0.28));
        animation: sheetSlideUp var(--m3-spatial-default);
        box-sizing: border-box;
        touch-action: pan-y;
        will-change: transform;
      }
      @keyframes sheetSlideUp {
        from { transform: translateY(100%); }
        to { transform: translateY(0); }
      }
      .sheet-handle {
        width: 32px;
        height: 4px;
        background: var(--ha-bottom-sheet-handle-color, var(--m3-on-surface-variant));
        opacity: 0.4;
        border-radius: var(--m3-radius-full);
        margin: 2px auto 12px;
        cursor: pointer;
      }
      .sheet-header {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 10px;
        padding-bottom: 10px;
        margin-bottom: 14px;
        border-bottom: 1px solid var(--m3-outline-variant);
        text-align: left;
      }
      .sheet-header-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
      }
      .close-button {
        position: relative;
        overflow: hidden;
        background: transparent;
        border: none;
        width: 40px;
        height: 40px;
        padding: 0;
        cursor: pointer;
        color: var(--m3-on-surface-variant);
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--m3-radius-full);
        flex-shrink: 0;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .close-button:hover {
        background-color: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }
      .close-button:active {
        background-color: var(--m3-state-press);
        border-radius: var(--m3-radius-md);
        transform: scale(0.92);
      }
      .close-button ha-icon { --mdc-icon-size: 20px; }
      .sheet-title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-title-large-size, 1.15em);
        font-weight: var(--md-sys-typescale-emphasized-title-large-weight, 600);
        color: var(--m3-on-surface);
      }
      .sheet-subtitle {
        font-size: var(--md-sys-typescale-body-medium-size, 0.85em);
        color: var(--m3-on-surface-variant);
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .sheet-options {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sheet-option-row {
        position: relative;
        overflow: hidden;
        min-height: 44px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border-radius: var(--m3-radius-md);
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        cursor: pointer;
        transition: background var(--m3-effects-fast), border-color var(--m3-effects-fast), border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
      }
      .sheet-option-row:hover:not(.selected) {
        background: var(--m3-surface-highest);
      }
      .sheet-option-row:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.98);
      }
      .sheet-option-row.selected {
        border-color: color-mix(in srgb, var(--m3-primary) 42%, transparent);
        background: var(--m3-secondary-container);
      }
      .sheet-icon-wrapper {
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-sm);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .sheet-icon-wrapper.never {
        background: color-mix(in srgb, var(--m3-good) 18%, transparent);
        color: var(--m3-good);
      }
      .sheet-icon-wrapper.soc_threshold {
        background: color-mix(in srgb, var(--m3-warn) 18%, transparent);
        color: var(--m3-warn);
      }
      .sheet-icon-wrapper.off_grid {
        background: color-mix(in srgb, var(--m3-danger) 18%, transparent);
        color: var(--m3-danger);
      }
      .sheet-icon-wrapper ha-icon {
        --mdc-icon-size: 20px;
      }
      .sheet-option-text {
        display: flex;
        flex-direction: column;
        flex-grow: 1;
      }
      .sheet-option-label {
        font-weight: 700;
        font-size: 0.95em;
        color: var(--m3-on-surface);
      }
      .sheet-option-desc {
        font-size: 0.78em;
        color: var(--m3-on-surface-variant);
        margin-top: 2px;
      }
      .sheet-check-icon {
        --mdc-icon-size: 20px;
        color: var(--m3-primary);
      }

      /* RESPONSIVE DESIGN FOR SMALLER SCREENS */
      @media (max-width: 850px) {
        .header {
          flex-direction: column;
          align-items: flex-start;
          gap: 12px;
        }
        .header-right {
          width: 100%;
          justify-content: flex-start;
        }
        
        .panel-container.grid-mode {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 12px;
        }
        
        .busbar, .tab-number, .breaker-box.empty {
          display: none !important;
        }

        .breaker-box {
          flex-direction: row !important;
          width: 100%;
          box-sizing: border-box;
        }

        .breaker-content {
          padding: 8px 10px !important;
          border-radius: 0 var(--m3-radius-sm) var(--m3-radius-sm) 0 !important;
          min-width: 0;
        }

        .breaker-name {
          font-size: 0.9em;
        }

        .breaker-metrics {
          gap: 8px;
          flex-wrap: wrap;
          font-size: 0.8em;
        }
        
        .breaker-switch-area {
          padding: 0 10px !important;
          border-radius: var(--m3-radius-sm) 0 0 var(--m3-radius-sm) !important;
          border: none !important;
          border-right: 1px solid #111 !important;
        }
        
        .breaker-track {
          width: 40px !important;
          height: 24px !important;
        }
        
        .breaker-handle {
          width: 20px !important;
          height: 20px !important;
          font-size: 9px !important;
          transform: translateX(2px) !important;
        }

        .breaker-handle.on { 
          transform: translateX(18px) !important; 
        }
        
        .breaker-handle.on.locked { 
          color: #81c784 !important; 
        }

        .priority-btn {
          padding: 3px 8px;
          font-size: 0.65em;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }
}

// --- VISUAL EDITOR ---

class PassableSpanPanelCardEditor extends LitElement {
  static get properties() {
    return {
      hass: {},
      _config: { state: true },
    };
  }

  setConfig(config) {
    this._config = config || {};
  }

  _valueChanged(ev) {
    if (!this._config || !this.hass) return;

    const target = ev.target;
    const configValue = target.configValue || target.getAttribute("configValue");
    if (!configValue) return;

    const value = ev.detail && ev.detail.value !== undefined ? ev.detail.value : target.value;
    if (this._config[configValue] === value) return;

    const newConfig = { ...this._config };
    if (value === "" || value === undefined || value === null) {
      delete newConfig[configValue];
    } else {
      newConfig[configValue] = value;
    }

    this._config = newConfig;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: newConfig },
        bubbles: true,
        composed: true,
      })
    );
  }

  _renderEntityPicker(configValue, label, domainFilter = null, helpText = "") {
    const currentValue = this._config[configValue] || "";

    return html`
      <div class="option-row">
        <ha-entity-picker
          .hass=${this.hass}
          .value=${currentValue}
          .configValue=${configValue}
          .label=${label}
          .includeDomains=${domainFilter}
          @value-changed=${this._valueChanged}
          allow-custom-entity
        ></ha-entity-picker>
        ${helpText ? html`<span class="help-text">${helpText}</span>` : ""}
      </div>
    `;
  }

  render() {
    if (!this.hass || !this._config) return html``;

    return html`
      <div class="card-config">
        <div class="option-row">
          <label class="label">Panel Title (Optional)</label>
          <input
            class="input-text"
            .value=${this._config.title || ""}
            .configValue=${"title"}
            @input=${this._valueChanged}
            placeholder="Span Panel"
          />
        </div>

        <div class="option-row">
          <label class="label">Entity Keyword (Required)</label>
          <input
            class="input-text"
            .value=${this._config.entity_keyword || ""}
            .configValue=${"entity_keyword"}
            @input=${this._valueChanged}
            placeholder="span_panel"
            required
          />
          <span class="help-text">Base keyword used to auto-discover breakers and circuit sensors (e.g., span_panel).</span>
        </div>

        ${this._renderEntityPicker(
          "power_summary_entity",
          "Power Summary Entity (Required)",
          ["sensor"],
          "Main panel power sensor used for real-time total power, voltage, and amperage telemetry."
        )}

        <details class="advanced-section" open>
          <summary>Power Outage & Grid Settings</summary>
          <div class="details-content">
            ${this._renderEntityPicker(
              "grid_status_entity",
              "Power Grid Status Sensor (Optional)",
              ["binary_sensor"],
              "Binary sensor for grid status (on = Grid Active, off = Power Outage). Default: binary_sensor.power_grid_status"
            )}

            ${this._renderEntityPicker(
              "battery_soc_entity",
              "Battery State of Charge Entity (Optional)",
              ["sensor"],
              "Sensor for battery level percentage (e.g. sensor.span_panel_battery_percentage)."
            )}

            <div class="option-row">
              <label class="label">Battery Cutoff Threshold (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                class="input-text"
                .value=${this._config.battery_threshold !== undefined ? this._config.battery_threshold : 50}
                .configValue=${"battery_threshold"}
                @input=${this._valueChanged}
                placeholder="50"
              />
              <span class="help-text">Battery percentage threshold below which 'Until Battery' circuits shed during a grid outage (default: 50%).</span>
            </div>
          </div>
        </details>

        <details class="advanced-section">
          <summary>Advanced Naming Suffixes</summary>
          <div class="details-content">
            <div class="option-row">
              <label class="label">Power Sensor Suffix</label>
              <input
                class="input-text"
                .value=${this._config.power_suffix || ""}
                .configValue=${"power_suffix"}
                @input=${this._valueChanged}
                placeholder="_power"
              />
              <span class="help-text">Suffix appended to circuit names for power sensors (default: _power).</span>
            </div>

            <div class="option-row">
              <label class="label">Circuit Priority Suffix</label>
              <input
                class="input-text"
                .value=${this._config.priority_suffix || ""}
                .configValue=${"priority_suffix"}
                @input=${this._valueChanged}
                placeholder="_circuit_priority"
              />
              <span class="help-text">Suffix appended to circuit names for priority select entities (default: _circuit_priority).</span>
            </div>
          </div>
        </details>
      </div>
    `;
  }

  static get styles() {
    return css`
      .card-config {
        display: flex;
        flex-direction: column;
        gap: 16px;
        margin-top: 8px;
        font-family: var(--ha-font-family-body, var(--font-family, inherit));
      }
      .option-row {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .label {
        font-weight: 600;
        font-size: 0.9em;
        color: var(--md-sys-color-on-surface, var(--primary-text-color));
      }
      .input-text {
        width: 100%;
        min-height: 44px;
        padding: 10px 12px;
        border-radius: 4px;
        border: 1px solid var(--md-sys-color-outline, var(--secondary-text-color, #79747e));
        background: transparent;
        color: var(--md-sys-color-on-surface, var(--primary-text-color));
        font-size: 0.95em;
        box-sizing: border-box;
        transition: border-color 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00), box-shadow 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00);
      }
      .input-text:focus {
        border-color: var(--md-sys-color-primary, var(--primary-color));
        box-shadow: 0 0 0 1px var(--md-sys-color-primary, var(--primary-color));
        outline: none;
      }
      .input-text:focus-visible {
        outline: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--primary-color)));
        outline-offset: 2px;
      }
      .help-text {
        font-size: 0.75em;
        color: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
      }
      ha-entity-picker {
        width: 100%;
      }
      .advanced-section {
        border: 1px solid var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.2)));
        border-radius: var(--md-sys-shape-corner-large, 16px);
        padding: 10px 14px;
        background: var(--md-sys-color-surface-container, var(--card-background-color, rgba(128, 128, 128, 0.06)));
      }
      .advanced-section summary {
        cursor: pointer;
        font-weight: 600;
        font-size: 0.9em;
        color: var(--md-sys-color-primary, var(--primary-color));
      }
      .details-content {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-top: 12px;
      }
    `;
  }
}

if (!customElements.get("passable-span-panel-card")) {
  customElements.define("passable-span-panel-card", PassableSpanPanelCard);
}
if (!customElements.get("passable-span-panel-card-editor")) {
  customElements.define("passable-span-panel-card-editor", PassableSpanPanelCardEditor);
}

if (!customElements.get("span-panel-card")) {
  class LegacySpanPanelCard extends PassableSpanPanelCard {}
  customElements.define("span-panel-card", LegacySpanPanelCard);
}
if (!customElements.get("span-panel-card-editor")) {
  class LegacySpanPanelCardEditor extends PassableSpanPanelCardEditor {}
  customElements.define("span-panel-card-editor", LegacySpanPanelCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "passable-span-panel-card")) {
  window.customCards.push({
    type: "passable-span-panel-card",
    name: "Passable Span Panel Card",
    preview: true,
    description: "A sleek, universal visual breaker panel representation and real-time energy monitoring card for Span smart electrical panels.",
    documentationURL: "https://github.com/GBear09/passable-span-panel-card",
  });
}
