"use strict";

import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import * as models from "powerbi-models";

import "./../style/visual.less";
import { VisualFormattingSettingsModel } from "./settings";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import FilterAction = powerbi.FilterAction;
import DataView = powerbi.DataView;

type PresetKey =
    | "today" | "last7" | "last30"
    | "thisMonth" | "lastMonth" | "thisQuarter" | "thisYear" | "all";

interface Preset {
    key: PresetKey;
    label: string;
}

const PRESETS: Preset[] = [
    { key: "today", label: "Hoy" },
    { key: "last7", label: "Últimos 7 días" },
    { key: "last30", label: "Últimos 30 días" },
    { key: "thisMonth", label: "Mes actual" },
    { key: "lastMonth", label: "Mes anterior" },
    { key: "thisQuarter", label: "Trimestre actual" },
    { key: "thisYear", label: "Año actual" },
    { key: "all", label: "Todo" }
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Fecha "pura" (sin hora) representada como año/mes/día. */
interface DateOnly { y: number; m: number; d: number; }

const toDateOnly = (dt: Date): DateOnly => ({ y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() });
const toUtcMs = (x: DateOnly): number => Date.UTC(x.y, x.m, x.d);
const fromUtcMs = (ms: number): DateOnly => {
    const dt = new Date(ms);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate() };
};
const addDays = (x: DateOnly, n: number): DateOnly => fromUtcMs(toUtcMs(x) + n * DAY_MS);
const pad = (n: number): string => (n < 10 ? "0" + n : "" + n);
const toInputValue = (x: DateOnly): string => `${x.y}-${pad(x.m + 1)}-${pad(x.d)}`;
const fromInputValue = (v: string): DateOnly | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
};

export class Visual implements IVisual {
    private host: IVisualHost;
    private root: HTMLElement;
    private formattingSettings: VisualFormattingSettingsModel;
    private formattingSettingsService: FormattingSettingsService;

    private target: models.IFilterColumnTarget | null = null;
    private dataMin: DateOnly | null = null;
    private dataMax: DateOnly | null = null;

    private from: DateOnly | null = null;
    private to: DateOnly | null = null;
    private activePreset: PresetKey | null = "all";

    // Elementos del DOM
    private inputFrom!: HTMLInputElement;
    private inputTo!: HTMLInputElement;
    private clearBtn!: HTMLButtonElement;
    private presetsBox!: HTMLElement;
    private msg!: HTMLElement;
    private empty!: HTMLElement;
    private content!: HTMLElement;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.formattingSettingsService = new FormattingSettingsService();

        this.root = document.createElement("div");
        this.root.className = "drf";
        options.element.appendChild(this.root);

        this.buildDom();
    }

    // ---------------------------------------------------------------- DOM

    private buildDom(): void {
        this.empty = document.createElement("div");
        this.empty.className = "drf__empty";
        this.empty.textContent = "Añade un campo de fecha al visual para empezar a filtrar.";

        this.content = document.createElement("div");
        this.content.style.display = "contents";

        const range = document.createElement("div");
        range.className = "drf__range";

        const fieldFrom = this.createField("Desde", "drf-from");
        const fieldTo = this.createField("Hasta", "drf-to");
        this.inputFrom = fieldFrom.input;
        this.inputTo = fieldTo.input;

        this.clearBtn = document.createElement("button");
        this.clearBtn.type = "button";
        this.clearBtn.className = "drf__clear";
        this.clearBtn.textContent = "Borrar";
        this.clearBtn.title = "Borrar filtro de fechas";
        this.clearBtn.addEventListener("click", () => this.applyPreset("all"));

        // El botón vive en la fila de la etiqueta "Hasta", arriba a la derecha, sin ocupar altura extra.
        const toLabel = fieldTo.wrap.querySelector("label") as HTMLElement;
        const toHead = document.createElement("div");
        toHead.className = "drf__head";
        toLabel.replaceWith(toHead);
        toHead.append(toLabel, this.clearBtn);

        range.append(fieldFrom.wrap, fieldTo.wrap);

        this.presetsBox = document.createElement("div");
        this.presetsBox.className = "drf__presets";
        this.presetsBox.setAttribute("role", "group");
        this.presetsBox.setAttribute("aria-label", "Atajos de fecha");
        for (const p of PRESETS) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "drf__chip";
            b.dataset.key = p.key;
            b.textContent = p.label;
            b.setAttribute("aria-pressed", "false");
            b.addEventListener("click", () => this.applyPreset(p.key));
            this.presetsBox.appendChild(b);
        }

        this.msg = document.createElement("div");
        this.msg.className = "drf__msg";
        this.msg.setAttribute("role", "status");

        this.inputFrom.addEventListener("change", () => this.onManualChange());
        this.inputTo.addEventListener("change", () => this.onManualChange());

        this.content.append(range, this.presetsBox, this.msg);
        this.root.append(this.empty, this.content);
    }

    private createField(label: string, id: string) {
        const wrap = document.createElement("div");
        wrap.className = "drf__field";
        const lab = document.createElement("label");
        lab.htmlFor = id;
        lab.textContent = label;
        const input = document.createElement("input");
        input.type = "date";
        input.id = id;
        wrap.append(lab, input);
        return { wrap, input };
    }

    // ------------------------------------------------------------- update

    public update(options: VisualUpdateOptions): void {
        const dataView: DataView | undefined = options.dataViews && options.dataViews[0];

        this.formattingSettings = this.formattingSettingsService.populateFormattingSettingsModel(
            VisualFormattingSettingsModel,
            dataView
        );
        const s = this.formattingSettings.appearance;
        this.root.style.setProperty("--accent", s.accentColor.value.value);
        this.root.style.setProperty("--fs", `${s.fontSize.value}px`);
        this.updatePresetVisibility();

        this.readData(dataView);

        const hasField = !!this.target;
        this.empty.style.display = hasField ? "none" : "block";
        this.content.style.display = hasField ? "contents" : "none";
        if (!hasField) {
            return;
        }

        this.restoreFromJsonFilters(options.jsonFilters);
        this.render();
    }

    /** Muestra solo los atajos activados en el panel de formato. */
    private updatePresetVisibility(): void {
        const cfg = this.formattingSettings.presets as unknown as Record<string, { value: boolean }>;
        let visible = 0;
        this.presetsBox.querySelectorAll<HTMLButtonElement>(".drf__chip").forEach(b => {
            const on = !!cfg[b.dataset.key as string]?.value;
            b.style.display = on ? "" : "none";
            if (on) { visible++; }
        });
        const show = this.formattingSettings.appearance.showPresets.value && visible > 0;
        this.presetsBox.style.display = show ? "flex" : "none";
    }

    private readData(dataView: DataView | undefined): void {
        this.target = null;
        this.dataMin = null;
        this.dataMax = null;

        const cat = dataView?.categorical?.categories?.[0];
        if (!cat) {
            return;
        }

        // queryName tiene la forma "Tabla.Columna". No funciona con jerarquías de fecha:
        // hay que arrastrar el campo de fecha directamente, no "Jerarquía de fechas".
        const queryName = cat.source.queryName ?? "";
        const idx = queryName.indexOf(".");
        if (idx > 0) {
            this.target = {
                table: queryName.substring(0, idx),
                column: queryName.substring(idx + 1)
            };
        }

        let min = Number.POSITIVE_INFINITY;
        let max = Number.NEGATIVE_INFINITY;
        for (const v of cat.values) {
            if (v instanceof Date) {
                const ms = toUtcMs(toDateOnly(v));
                if (ms < min) { min = ms; }
                if (ms > max) { max = ms; }
            }
        }
        if (isFinite(min) && isFinite(max)) {
            this.dataMin = fromUtcMs(min);
            this.dataMax = fromUtcMs(max);
        }
    }

    /** Recupera el rango guardado en el informe (al recargar o al cambiar de página). */
    private restoreFromJsonFilters(jsonFilters: powerbi.IFilter[] | undefined): void {
        const f = jsonFilters && (jsonFilters[0] as any);
        if (!f || !Array.isArray(f.conditions) || f.conditions.length === 0) {
            this.from = null;
            this.to = null;
            this.activePreset = "all";
            return;
        }

        let from: DateOnly | null = null;
        let to: DateOnly | null = null;
        for (const c of f.conditions) {
            const parsed = new Date(c.value);
            if (isNaN(parsed.getTime())) { continue; }
            const d = { y: parsed.getUTCFullYear(), m: parsed.getUTCMonth(), d: parsed.getUTCDate() };
            if (c.operator === "GreaterThanOrEqual" || c.operator === "GreaterThan") { from = d; }
            if (c.operator === "LessThan") { to = addDays(d, -1); }          // límite superior exclusivo
            if (c.operator === "LessThanOrEqual") { to = d; }
        }

        const changed =
            JSON.stringify(from) !== JSON.stringify(this.from) ||
            JSON.stringify(to) !== JSON.stringify(this.to);
        this.from = from;
        this.to = to;
        if (changed) {
            this.activePreset = this.detectPreset();
        }
    }

    // ------------------------------------------------------------- render

    private render(): void {
        this.inputFrom.value = this.from ? toInputValue(this.from) : "";
        this.inputTo.value = this.to ? toInputValue(this.to) : "";

        if (this.dataMin) {
            this.inputFrom.min = this.inputTo.min = toInputValue(this.dataMin);
        }
        if (this.dataMax) {
            this.inputFrom.max = this.inputTo.max = toInputValue(this.dataMax);
        }

        this.clearBtn.disabled = !this.from && !this.to;

        this.presetsBox.querySelectorAll<HTMLButtonElement>(".drf__chip").forEach(b => {
            b.setAttribute("aria-pressed", String(b.dataset.key === this.activePreset));
        });
    }

    // ------------------------------------------------------------ acciones

    private onManualChange(): void {
        const from = fromInputValue(this.inputFrom.value);
        const to = fromInputValue(this.inputTo.value);

        if (from && to && toUtcMs(from) > toUtcMs(to)) {
            this.msg.textContent = "La fecha «Desde» no puede ser posterior a «Hasta».";
            return;
        }
        this.msg.textContent = "";
        this.from = from;
        this.to = to;
        this.activePreset = this.detectPreset();
        this.applyFilter();
        this.render();
    }

    private applyPreset(key: PresetKey): void {
        this.msg.textContent = "";
        const range = this.computePreset(key);
        this.from = range.from;
        this.to = range.to;
        this.activePreset = key;
        this.applyFilter();
        this.render();
    }

    private today(): DateOnly {
        const useData = this.formattingSettings?.appearance.anchorToData.value && this.dataMax;
        return useData ? (this.dataMax as DateOnly) : toDateOnly(new Date());
    }

    private computePreset(key: PresetKey): { from: DateOnly | null; to: DateOnly | null } {
        const t = this.today();
        switch (key) {
            case "today":
                return { from: t, to: t };
            case "last7":
                return { from: addDays(t, -6), to: t };
            case "last30":
                return { from: addDays(t, -29), to: t };
            case "thisMonth":
                return { from: { y: t.y, m: t.m, d: 1 }, to: { y: t.y, m: t.m + 1, d: 0 } };
            case "lastMonth":
                return { from: { y: t.y, m: t.m - 1, d: 1 }, to: { y: t.y, m: t.m, d: 0 } };
            case "thisQuarter": {
                const q = Math.floor(t.m / 3) * 3;
                return { from: { y: t.y, m: q, d: 1 }, to: { y: t.y, m: q + 3, d: 0 } };
            }
            case "thisYear":
                return { from: { y: t.y, m: 0, d: 1 }, to: { y: t.y, m: 11, d: 31 } };
            case "all":
            default:
                return { from: null, to: null };
        }
    }

    /** Normaliza fechas como {y, m: 12, d: 0} (último día del mes anterior). */
    private normalize(x: DateOnly): DateOnly {
        return toDateOnly(new Date(x.y, x.m, x.d));
    }

    private detectPreset(): PresetKey | null {
        if (!this.from && !this.to) { return "all"; }
        const same = (a: DateOnly | null, b: DateOnly | null) =>
            (!a && !b) || (!!a && !!b && toUtcMs(this.normalize(a)) === toUtcMs(this.normalize(b)));
        for (const p of PRESETS) {
            if (p.key === "all") { continue; }
            const r = this.computePreset(p.key);
            if (same(r.from, this.from) && same(r.to, this.to)) { return p.key; }
        }
        return null;
    }

    private applyFilter(): void {
        if (!this.target) { return; }

        const from = this.from ? this.normalize(this.from) : null;
        const to = this.to ? this.normalize(this.to) : null;

        if (!from && !to) {
            this.host.applyJsonFilter(null, "general", "filter", FilterAction.remove);
            return;
        }

        const conditions: models.IAdvancedFilterCondition[] = [];
        if (from) {
            conditions.push({
                operator: "GreaterThanOrEqual",
                value: new Date(toUtcMs(from)).toISOString()
            });
        }
        if (to) {
            // Límite superior exclusivo (día siguiente): incluye todo el último día aunque la columna tenga hora.
            conditions.push({
                operator: "LessThan",
                value: new Date(toUtcMs(to) + DAY_MS).toISOString()
            });
        }

        const filter = new models.AdvancedFilter(this.target, "And", ...conditions);
        this.host.applyJsonFilter(filter, "general", "filter", FilterAction.merge);
    }

    // --------------------------------------------------------- formatting

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.formattingSettings);
    }
}
