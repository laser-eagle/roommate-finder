import LeaseParty from './lease_party.entity.js';
import LeaseAgreement from './lease_agreement.entity.js';
import LeaseDocument from './lease_document.entity.js';
import SignatureRequest from './signature_request.entity.js';
import RenewalOffer from './renewal_offer.entity.js';
import RenewalResponse from './renewal_response.entity.js';
import Charge from './charge.entity.js';
import PaymentRecord from './payment_record.entity.js';
import PaymentAllocation from './payment_allocation.entity.js';
import PaymentAdjustment from './payment_adjustment.entity.js';
import PaymentTransaction from './payment_transaction.entity.js';
import Receipt from './receipt.entity.js';
import MaintenanceRequest from './maintenance_request.entity.js';
import MaintenanceUpdate from './maintenance_update.entity.js';
import MaintenanceAttachment from './maintenance_attachment.entity.js';
import Announcement from './announcement.entity.js';
import AnnouncementRecipient from './announcement_recipient.entity.js';

export default [
  LeaseParty,
  LeaseAgreement,
  LeaseDocument,
  SignatureRequest,
  RenewalOffer,
  RenewalResponse,
  Charge,
  PaymentRecord,
  PaymentAllocation,
  PaymentAdjustment,
  PaymentTransaction,
  Receipt,
  MaintenanceRequest,
  MaintenanceUpdate,
  MaintenanceAttachment,
  Announcement,
  AnnouncementRecipient,
];
