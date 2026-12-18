import { SetMetadata } from '@nestjs/common';

export const CLIENT_PORTAL_KEY = 'clientPortal';

/**
 * Ruta que también puede usar un usuario de cliente (rol CLIENTE).
 * Cualquier otra ruta se le niega, aunque no exija módulo.
 */
export const ClientPortal = () => SetMetadata(CLIENT_PORTAL_KEY, true);
