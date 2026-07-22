import { useMemo } from 'react';
import { can, readableMenus } from '../utils/permissions';

export function usePermissions(auth) {
    return useMemo(() => ({
        can: (menuKey, ability = 'read') => can(auth, menuKey, ability),
        readableMenus: readableMenus(auth),
    }), [auth]);
}
