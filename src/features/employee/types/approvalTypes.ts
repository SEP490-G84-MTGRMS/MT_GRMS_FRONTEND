export type ApprovalRequestType = 'profile' | 'attendance';

export type ApprovalRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ApprovalRequest {
  id: string;
  type: ApprovalRequestType; // profile | attendance
  employeeId: string;
  employeeName: string;
  avatarUrl?: string;
  branchName: string;
  title: string;
  description: string;
  createdAt: string;
  status: ApprovalRequestStatus;
  detailPayload?: Record<string, any>;
}
