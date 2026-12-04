export type Role = "ADMIN" | "DESIGNER" | "SALE";
export type TaskStatus = "DESIGNING" | "WAITING_DEPOSIT" | "WAITING_ORDER" | "SAPO_ORDERED" | "NO_ORDER";

export interface User {
  uid: string;
  username: string;
  displayName: string;
  role: Role;
  active: boolean;
  createdAt: any; // Firestore Timestamp
  createdByUid: string | null;
}

export interface Task {
  id: string;
  name: string;
  url: string;
  source?: 'SAPO';
  tenant?: string;
  conversationId?: string;
  conversationKey?: string;
  conversationSortMs?: number;
  creationOrigin?: 'WEB' | 'EXTENSION';
  status: TaskStatus;
  linkClickCount: number;
  sapoOrderCode: string | null;
  
  createdAt: any;
  updatedAt: any;
  designCompletedAt: any | null;
  lastDesignOpenedAt?: any;
  saleWaitingAt?: any;
  sapoOrderedAt: any | null;
  noOrderAt: any | null;

  createdByUid: string;
  createdByName: string | null;
  updatedByUid: string;
  updatedByName: string | null;
}
