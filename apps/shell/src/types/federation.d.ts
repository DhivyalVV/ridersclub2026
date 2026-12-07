/// <reference types="vite/client" />

declare module 'community/App' {
  import type * as React from 'react';

  export interface CommunityRemoteAppProps {
    initialSection?: 'communities' | 'news';
  }

  export const CommunityRemoteApp: React.ComponentType<CommunityRemoteAppProps>;
  export default CommunityRemoteApp;
}

declare module 'rides/App' {
  import type * as React from 'react';

  export const RidesRemoteApp: React.ComponentType;
  export default RidesRemoteApp;
}

declare module 'help/App' {
  import type * as React from 'react';

  export const HelpRemoteApp: React.ComponentType;
  export default HelpRemoteApp;
}

declare module 'mechanics/App' {
  import type * as React from 'react';

  export const MechanicsRemoteApp: React.ComponentType;
  export default MechanicsRemoteApp;
}

declare module 'garage/App' {
  import type * as React from 'react';

  export const GarageRemoteApp: React.ComponentType;
  export default GarageRemoteApp;
}

declare module 'marketplace/App' {
  import type * as React from 'react';

  export const MarketplaceRemoteApp: React.ComponentType;
  export default MarketplaceRemoteApp;
}

declare module 'news/App' {
  import type * as React from 'react';

  export const NewsRemoteApp: React.ComponentType;
  export default NewsRemoteApp;
}

declare module 'splits/App' {
  import type * as React from 'react';

  export const SplitsRemoteApp: React.ComponentType;
  export default SplitsRemoteApp;
}
