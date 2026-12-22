// Route assembly: domain route tables gathered in mount order.
// 3D 家园（/soulmate-home）暂停开发：路由不挂载，代码保留在 soulmate-home/ 待重启。

import { lifeRoutes } from './life-routes.mjs'
import { companionRoutes } from './companion-routes.mjs';
import { personaRoutes } from './persona-routes.mjs';
import { soulShareRoutes } from './soul-share-routes.mjs';
import { memoryRoutes } from './memory-routes.mjs';
import { assetRoutes } from './asset-routes.mjs';
import { proactiveRoutes } from './proactive-routes.mjs';
import { extensionRoutes } from './extension-routes.mjs';
import { cloudRoutes } from './cloud-routes.mjs';
import { usageRoutes } from './usage-routes.mjs';
import { eventRoutes } from './event-routes.mjs';
import { surfRoutes } from './surf-routes.mjs';
import { imChatRoutes } from './im-chat-routes.mjs';
import { updateRoutes } from './update-routes.mjs';
import { chatRoutes } from './chat-routes.mjs';
import { petRoutes } from './pet-routes.mjs';
import { neuronRoutes } from './neuron-routes.mjs';

export function buildRoutes(deps) {
  // The page and desktop window poll the same state. Revisions are per instance.
  const petSkinRevisions = new Map();
  return [
    ...personaRoutes({ ...deps, petSkinRevisions }),
    ...soulShareRoutes(deps),
    ...memoryRoutes(deps),
    ...companionRoutes(deps),
    ...lifeRoutes(deps),
    ...usageRoutes(deps),
    ...proactiveRoutes(deps),
    ...assetRoutes({ ...deps, petSkinRevisions }),
    ...extensionRoutes(deps),
    ...cloudRoutes(deps),
    ...eventRoutes(deps),
    ...surfRoutes(deps),
    ...(deps.douyin?.routes || []),
    ...imChatRoutes(deps),
    ...updateRoutes(deps),
    ...chatRoutes(deps),
    ...petRoutes(deps),
    ...neuronRoutes(deps),
  ];
}
