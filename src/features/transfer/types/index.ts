export type TransferStatus = 'Pending' | 'InTransit' | 'Completed' | 'Cancelled' | 'Returned';

export interface Branch {
  id: string;
  code: string;
  name: string;
  address?: string;
  phone?: string;
}

export interface BatchItem {
  id: string;
  branchStockId: string;
  productId?: string;
  batchNumber: string;
  expiryDate: string;
  onHand: number;
  sellRawByWeight?: boolean;
  isExpired?: boolean;
}

export interface TransferItem {
  id: string;
  sourceBranchStockId: string;
  destinationBranchStockId?: string;
  productId: string;
  productCode: string;
  productName: string;
  unitName: string;
  onHandSender: number;
  onHandReceiver: number;
  sentQty: number;
  receivedQty?: number;
  unitPrice: number;
  amount: number;
  batchNumber?: string;
  expiryDate?: string;
  note?: string;
  hasBatchManagement?: boolean;
  sellRawByWeight?: boolean;
  batches?: BatchItem[];
}

export interface TransferOrder {
  id: string;
  transferCode: string;
  fromBranchId: string;
  fromBranchName: string;
  toBranchId: string;
  toBranchName: string;
  createdBy: string;
  createdById?: string;
  dispatchedById?: string;
  dispatchedByName?: string;
  receivedById?: string;
  receivedByName?: string;
  transferDate: string;
  createdAt: string;
  dispatchedAt?: string;
  completedAt?: string;
  receiveDate?: string;
  status: TransferStatus;
  hasDiscrepancy: boolean;
  rowVersion: number;
  totalAmount: number;
  note?: string;
  items: TransferItem[];
}

export interface TransferFilterState {
  searchCode: string;
  fromBranchId: string;
  toBranchId: string;
  statusList: TransferStatus[];
  filterTransferDate: boolean;
  filterReceiveDate: boolean;
  timeRange: 'all' | 'this_month' | 'custom';
  customDate?: string;
  recvStatus: 'all' | 'match' | 'mismatch';
}
