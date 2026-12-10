"use strict";

import powerbi from "powerbi-visuals-api";
import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

class AppearanceCard extends formattingSettings.SimpleCard {
    accentColor = new formattingSettings.ColorPicker({
        name: "accentColor",
        displayName: "Color de acento",
        value: { value: "#0F6CBD" }
    });

    fontSize = new formattingSettings.NumUpDown({
        name: "fontSize",
        displayName: "Tamaño de fuente",
        value: 12,
        options: {
            minValue: { type: powerbi.visuals.ValidatorType.Min, value: 9 },
            maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 24 }
        }
    });

    showPresets = new formattingSettings.ToggleSwitch({
        name: "showPresets",
        displayName: "Mostrar atajos",
        value: true
    });

    anchorToData = new formattingSettings.ToggleSwitch({
        name: "anchorToData",
        displayName: "Usar la última fecha de los datos como «hoy»",
        value: false
    });

    name: string = "appearance";
    displayName: string = "Apariencia";
    slices: Array<formattingSettings.Slice> = [this.accentColor, this.fontSize, this.showPresets, this.anchorToData];
}

class PresetsCard extends formattingSettings.SimpleCard {
    today = new formattingSettings.ToggleSwitch({
        name: "today",
        displayName: "Hoy",
        value: true
    });

    last7 = new formattingSettings.ToggleSwitch({
        name: "last7",
        displayName: "Últimos 7 días",
        value: true
    });

    last30 = new formattingSettings.ToggleSwitch({
        name: "last30",
        displayName: "Últimos 30 días",
        value: true
    });

    thisMonth = new formattingSettings.ToggleSwitch({
        name: "thisMonth",
        displayName: "Mes actual",
        value: true
    });

    lastMonth = new formattingSettings.ToggleSwitch({
        name: "lastMonth",
        displayName: "Mes anterior",
        value: true
    });

    thisQuarter = new formattingSettings.ToggleSwitch({
        name: "thisQuarter",
        displayName: "Trimestre actual",
        value: true
    });

    thisYear = new formattingSettings.ToggleSwitch({
        name: "thisYear",
        displayName: "Año actual",
        value: true
    });

    all = new formattingSettings.ToggleSwitch({
        name: "all",
        displayName: "Todo",
        value: true
    });

    name: string = "presets";
    displayName: string = "Atajos";
    slices: Array<formattingSettings.Slice> = [this.today, this.last7, this.last30, this.thisMonth, this.lastMonth, this.thisQuarter, this.thisYear, this.all];
}

export class VisualFormattingSettingsModel extends formattingSettings.Model {
    appearance = new AppearanceCard();
    presets = new PresetsCard();
    cards = [this.appearance, this.presets];
}
