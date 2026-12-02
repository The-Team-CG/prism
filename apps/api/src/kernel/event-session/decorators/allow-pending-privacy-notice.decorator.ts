import { SetMetadata } from '@nestjs/common';

export const ALLOW_PENDING_PRIVACY_NOTICE_METADATA = 'allowPendingPrivacyNotice';

export const AllowPendingPrivacyNotice = () => SetMetadata(ALLOW_PENDING_PRIVACY_NOTICE_METADATA, true);
