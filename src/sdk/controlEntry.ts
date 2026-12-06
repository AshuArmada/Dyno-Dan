import { mountOnSiteControlPanel } from "./controlPanel";

export { mountOnSiteControlPanel };
(globalThis as Record<string, unknown>).DynoDanControl = { mount: mountOnSiteControlPanel };
