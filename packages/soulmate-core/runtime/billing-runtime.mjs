// Billing-facing assembly shared by the live host turn observer and the two billing snapshots.
import { createBillingSnapshot } from './billing-snapshot.mjs';
import { createHostTurnBilling } from './host-turn-billing.mjs';
import { createProviderVendor } from './provider-vendor.mjs';

export function createBillingRuntime({ ctx, home, loadUsageConfig, getProfileContext, desktopSelection, pushEvent, warn }) {
  const vendorOf = createProviderVendor({ getProfileContext, warn });
  const snapshots = createBillingSnapshot({ home, loadUsageConfig, vendorOf });
  const hostTurn = createHostTurnBilling({
    ctx, home, loadUsageConfig, vendorOf,
    getRoute: () => (typeof desktopSelection?.current === 'function' ? desktopSelection.current() : {}),
    pushEvent, warn,
  });
  return { ...snapshots, recordMessage: hostTurn.recordMessage, getTurnCost: hostTurn.getTurnCost, dispose: hostTurn.dispose, vendorOf };
}
