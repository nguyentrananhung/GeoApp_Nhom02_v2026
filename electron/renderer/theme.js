import { createContext, useContext } from 'react';
import { webDarkTheme, webLightTheme } from '@fluentui/react-components';

// Catppuccin Mocha, https://catppuccin.com/palette/
export const mocha = {
  crust: '#11111b',
  mantle: '#181825',
  base: '#1e1e2e',
  surface0: '#313244',
  surface1: '#45475a',
  surface2: '#585b70',
  subtext: '#a6adc8',
  text: '#cdd6f4',
  lavender: '#b4befe',
  mauve: '#cba6f7',
  blue: '#89b4fa',
  peach: '#fab387',
  teal: '#94e2d5',
  green: '#a6e3a1',
  yellow: '#f9e2af',
  red: '#f38ba8',
};

// Catppuccin Latte with darker accent colors for controls and fine lines.
export const latte = {
  crust: '#e6e9ef',
  mantle: '#eff1f5',
  base: '#fcfcfe',
  surface0: '#e6e9ef',
  surface1: '#ccd0da',
  surface2: '#858ca5',
  subtext: '#535975',
  text: '#2e344e',
  lavender: '#4f46aa',
  mauve: '#7328ae',
  blue: '#1954b8',
  peach: '#ad4813',
  teal: '#08776f',
  green: '#397322',
  yellow: '#896000',
  red: '#b31545',
};

export const themePalettes = { dark: mocha, light: latte };
export const GeoPaletteContext = createContext(mocha);
export const useGeoPalette = () => useContext(GeoPaletteContext);

function createFluentTheme(base, palette, onBrand) {
  return {
    ...base,
    colorNeutralBackground1: palette.base,
    colorNeutralBackground1Hover: palette.surface0,
    colorNeutralBackground1Pressed: palette.surface1,
    colorNeutralBackground1Selected: palette.surface0,
    colorNeutralBackground2: palette.mantle,
    colorNeutralBackground3: palette.surface0,
    colorNeutralBackgroundDisabled: palette.surface0,
    colorNeutralForeground1: palette.text,
    colorNeutralForeground1Hover: palette.text,
    colorNeutralForeground2: palette.subtext,
    colorNeutralForeground3: palette.subtext,
    colorNeutralForegroundOnBrand: onBrand,
    colorNeutralForegroundInverted: onBrand,
    colorNeutralStroke1: palette.surface2,
    colorNeutralStroke1Hover: palette.lavender,
    colorNeutralStroke2: palette.surface1,
    colorBrandBackground: palette.lavender,
    colorBrandBackgroundHover: palette.mauve,
    colorBrandBackgroundPressed: palette.blue,
    colorBrandForeground1: palette.lavender,
    colorBrandForeground2: palette.lavender,
    colorCompoundBrandBackground: palette.lavender,
    colorCompoundBrandBackgroundHover: palette.mauve,
    colorCompoundBrandBackgroundPressed: palette.blue,
    colorCompoundBrandForeground1: palette.lavender,
    colorCompoundBrandStroke: palette.lavender,
    colorStrokeFocus1: palette.crust,
    colorStrokeFocus2: palette.lavender,
  };
}

export const geoThemes = {
  dark: createFluentTheme(webDarkTheme, mocha, mocha.crust),
  light: createFluentTheme(webLightTheme, latte, '#ffffff'),
};
