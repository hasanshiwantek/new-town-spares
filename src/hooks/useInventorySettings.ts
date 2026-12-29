import { useAppSelector } from "@/hooks/useReduxHooks";

/**
 * The store's inventory and backorder display settings
 * (`web/inventory/settings`, loaded in SiteStartup). null until they load or
 * if they fail: show no optional stock text then. They never decide whether a
 * product can be bought (`isSellable` in utils/stock).
 */
export function useInventorySettings() {
  return useAppSelector((state) => state.inventory.settings);
}
