// Proporciones para encajar imágenes antes de subirlas (ImageCropper).

// El retrato de una ficha sale en Fichas (16:9), en Participantes (4:3) y como avatar.
export const SHEET_CROP = {
  aspects: [['4:3', 4 / 3], ['16:9', 16 / 9], ['1:1', 1], ['3:4', 3 / 4]],
  previews: [{ label: 'Fichas', w: 112, h: 63 }, { label: 'Participantes', w: 84, h: 63 }, { label: 'Avatar', w: 48, h: 48, round: true }],
};

export const ICON_CROP = {
  aspects: [['1:1', 1]],
  previews: [{ label: 'Menú', w: 40, h: 40 }, { label: 'Campañas', w: 72, h: 72 }],
};
