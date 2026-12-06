import { mountOnSiteControlPanel } from "./controlPanel";

export { mountOnSiteControlPanel, mountOnSiteControlPanel as mount };
(globalThis as Record<string, unknown>).DynoDanControl = { mount: mountOnSiteControlPanel };
