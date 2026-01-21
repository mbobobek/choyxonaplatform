import type { TenantId } from '@shared-types';
import { formatCurrency } from '@shared-utils';

const tenantId: TenantId = 'demo-tenant';

console.log('validation', tenantId, formatCurrency(12.5));
