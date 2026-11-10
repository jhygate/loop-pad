const SKINS = [
  { id: "plain", label: "Plain" },
  { id: "brutal", label: "Brutal" },
  { id: "rings", label: "Rings" },
] as const;

type SkinId = (typeof SKINS)[number]["id"];

const STORAGE_KEY = "looppad.skin";

function isSkin(value: string | null): value is SkinId {
  return SKINS.some(skin => skin.id === value);
}

function readStoredSkin(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeSkin(skin: SkinId) {
  try {
    localStorage.setItem(STORAGE_KEY, skin);
  } catch {}
}

function initialSkin(): SkinId {
  const fromUrl = new URLSearchParams(location.search).get("skin");
  if (isSkin(fromUrl)) return fromUrl;
  const stored = readStoredSkin();
  return isSkin(stored) ? stored : "plain";
}

export function initSkinPicker(menuId: string) {
  const menu = document.getElementById(menuId);
  menu.innerHTML = `
    <h2 class="skin-menu-title">Skins</h2>
    ${SKINS.map(skin => `
      <button type="button" class="skin-option" data-skin-option="${skin.id}">
        <span class="skin-swatch skin-swatch-${skin.id}"></span>
        ${skin.label}
      </button>`).join("")}
  `;

  const apply = (skin: SkinId) => {
    document.documentElement.dataset.skin = skin;
    for (const option of menu.querySelectorAll<HTMLElement>("[data-skin-option]")) {
      option.setAttribute("aria-pressed", String(option.dataset.skinOption === skin));
    }
  };

  menu.addEventListener("click", event => {
    const option = (event.target as HTMLElement).closest<HTMLElement>("[data-skin-option]");
    if (!option || !isSkin(option.dataset.skinOption)) return;
    storeSkin(option.dataset.skinOption);
    apply(option.dataset.skinOption);
    menu.hidePopover();
  });

  apply(initialSkin());
}
