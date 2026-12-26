
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut } from "firebase/auth";
import { SUPER_OWNER_EMAIL } from "../utils/workspaceContext";
import { 
  getFirestore, 
  collection, 
  getDocs, 
  setDoc as firebaseSetDoc, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  writeBatch,
  limit,
  getDoc,
  where,
  addDoc as firebaseAddDoc,
  updateDoc as firebaseUpdateDoc
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBOX8Aki0Cb5rfIxtUb2zoZZuV9h8Z-yJY",
  authDomain: "sales-495ee.firebaseapp.com",
  projectId: "sales-495ee",
  storageBucket: "sales-495ee.firebasestorage.app",
  messagingSenderId: "44885503140",
  appId: "1:44885503140:web:5589564599fa23b1d3ca31",
  measurementId: "G-C219JTHC23"
};

let app;
let firestore: any;
export let auth: any;

try {
    app = initializeApp(firebaseConfig);
    firestore = getFirestore(app);
    auth = getAuth(app);
} catch (error) {
    console.error("Firebase Initialization Error:", error);
}

const removeUndefined = (data: any): any => {
    if (data === undefined) return null;
    if (data === null || typeof data !== 'object') return data;
    if (data instanceof Date) return data;
    
    // Handle Firestore Timestamp
    if (data.toDate && typeof data.toDate === 'function') return data;
    // Handle DocumentReference
    if (data.firestore && data.path) return data;

    if (Array.isArray(data)) {
        return data.map(item => removeUndefined(item)).filter(item => item !== undefined);
    }
    
    const prepared: any = {};
    for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined) {
            prepared[key] = removeUndefined(data[key]);
        }
    }
    return prepared;
};

const setDoc = async (docRef: any, data: any) => firebaseSetDoc(docRef, removeUndefined(data));
const addDoc = async (collectionRef: any, data: any) => firebaseAddDoc(collectionRef, removeUndefined(data));
const updateDoc = async (docRef: any, data: any) => firebaseUpdateDoc(docRef, removeUndefined(data));

const sanitizeData = (data: any, seen = new WeakSet()): any => {
    if (!data) return data;
    if (typeof data !== 'object') return data;
    if (data instanceof Date) return data.toISOString();
    
    if (seen.has(data)) return '[Circular]';
    seen.add(data);

    if (Array.isArray(data)) return data.map(item => sanitizeData(item, seen));
    
    // Handle Firestore Timestamp
    if (data.toDate && typeof data.toDate === 'function') {
        return data.toDate().toISOString();
    }

    // Handle DocumentReference (circular)
    if (data.firestore && data.path) {
        return { id: data.id, path: data.path }; // Return a safe reference object
    }

    const sanitized: any = {};
    for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
            sanitized[key] = sanitizeData(data[key], seen);
        }
    }
    return sanitized;
};

const snapshotToArray = (snapshot: any) => {
    return snapshot.docs.map((d: any) => ({
        id: d.id,
        ...sanitizeData(d.data())
    }));
};

// Helper to safely execute DB calls
const safeDbCall = async (fn: () => Promise<any>, fallback: any = null) => {
    if (!firestore) return fallback;
    try {
        return await fn();
    } catch (e: any) {
        if (e?.code?.startsWith?.('auth/') || e?.message?.includes?.('auth/')) {
            console.warn("Auth Notice:", e?.code || e?.message);
        } else {
            console.warn("DB Operation Notice:", e?.message || e);
        }
        throw e;
    }
};

export const db = {
  async testConnection() {
      if (!firestore) return false;
      try {
          const q = query(collection(firestore, "products"), limit(1));
          await getDocs(q);
          return true;
      } catch (e) { return false; }
  },
  auth: {
    async signOut() {
        if (!auth) return;
        try {
            await firebaseSignOut(auth);
        } catch {
            // ignore sign-out errors
        }
    },
    async loginWithGoogle() {
        if (!auth) {
            const err = new Error("Firebase Auth is not initialized");
            (err as any).code = 'auth/configuration-not-found';
            throw err;
        }
        const OWNER_PERMISSIONS = [
            'manage_users', 'view_dashboard', 'view_products', 'manage_products',
            'manage_branches', 'record_sales', 'view_reports', 'view_advanced_reports',
            'manage_settlements', 'print_labels', 'manage_settings', 'manage_database',
            'manage_returns', 'manage_expenses', 'manage_customers', 'manage_suppliers',
            'manage_purchase_orders'
        ];
        try {
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            const result = await signInWithPopup(auth, provider);
            const fbUser = result.user;
            const rawEmail = (fbUser.email || '').trim();
            const normalizedEmail = rawEmail.toLowerCase();

            if (!normalizedEmail || fbUser.emailVerified === false) {
                await firebaseSignOut(auth).catch(() => {});
                const err = new Error("Google account email is missing or unverified");
                (err as any).code = 'app/email-unverified';
                throw err;
            }

            const isFixedOwner = normalizedEmail === SUPER_OWNER_EMAIL.toLowerCase();
            const usersCol = collection(firestore, "users");
            const nowIso = new Date().toISOString();

            // Look up existing user by email (normalized or exact), username, or Firebase UID
            let existingDoc: { id: string; data: any } | null = null;
            try {
                const byEmailLower = await getDocs(query(usersCol, where("email", "==", normalizedEmail)));
                if (!byEmailLower.empty) {
                    existingDoc = { id: byEmailLower.docs[0].id, data: sanitizeData(byEmailLower.docs[0].data()) };
                } else if (rawEmail !== normalizedEmail) {
                    const byEmailRaw = await getDocs(query(usersCol, where("email", "==", rawEmail)));
                    if (!byEmailRaw.empty) {
                        existingDoc = { id: byEmailRaw.docs[0].id, data: sanitizeData(byEmailRaw.docs[0].data()) };
                    }
                }
                if (!existingDoc) {
                    const byUsername = await getDocs(query(usersCol, where("username", "==", normalizedEmail)));
                    if (!byUsername.empty) {
                        existingDoc = { id: byUsername.docs[0].id, data: sanitizeData(byUsername.docs[0].data()) };
                    }
                }
                if (!existingDoc) {
                    const byUid = await getDoc(doc(firestore, "users", fbUser.uid));
                    if (byUid.exists()) {
                        existingDoc = { id: byUid.id, data: sanitizeData(byUid.data()) };
                    }
                }
            } catch (lookupErr) {
                if (!isFixedOwner) {
                    await firebaseSignOut(auth).catch(() => {});
                    throw lookupErr;
                }
            }

            // Fixed App Owner (kk.rizk@gmail.com): always guaranteed full admin & owner privileges
            if (isFixedOwner) {
                const ownerId = existingDoc?.id || fbUser.uid;
                const ownerRecord = {
                    ...(existingDoc?.data || {}),
                    id: ownerId,
                    username: existingDoc?.data?.username || normalizedEmail,
                    email: normalizedEmail,
                    fullName: existingDoc?.data?.fullName || fbUser.displayName || 'مالك التطبيق',
                    role: 'admin' as const,
                    isOwner: true,
                    isActive: true,
                    permissions: OWNER_PERMISSIONS,
                    lastLogin: nowIso,
                };
                try {
                    await setDoc(doc(firestore, "users", ownerId), ownerRecord);
                } catch (syncErr) {
                    console.warn("Owner profile sync warning:", syncErr);
                }
                return ownerRecord;
            }

            // Non-owner Google accounts: must be pre-registered by the owner/admin in Firestore users
            if (!existingDoc) {
                await firebaseSignOut(auth).catch(() => {});
                const err = new Error("Unauthorized Google account");
                (err as any).code = 'app/user-not-authorized';
                throw err;
            }

            if (existingDoc.data.role !== 'admin' && !existingDoc.data.isActive) {
                await firebaseSignOut(auth).catch(() => {});
                const err = new Error("Inactive account");
                (err as any).code = 'app/user-inactive';
                throw err;
            }

            try {
                await updateDoc(doc(firestore, "users", existingDoc.id), {
                    email: normalizedEmail,
                    lastLogin: nowIso,
                });
            } catch {
                // ignore non-critical lastLogin update failure
            }

            return {
                ...existingDoc.data,
                id: existingDoc.id,
                email: normalizedEmail,
                lastLogin: nowIso,
            };
        } catch (error: any) {
            console.warn("Google Sign-In note:", error?.code || error?.message);
            throw error;
        }
    },
    async login(identifier: string) {
        const clean = identifier.trim();
        if (!clean) return null;
        const usersCol = collection(firestore, "users");
        const byUsername = await getDocs(query(usersCol, where("username", "==", clean)));
        if (!byUsername.empty) {
            return { id: byUsername.docs[0].id, ...sanitizeData(byUsername.docs[0].data()) };
        }
        const lower = clean.toLowerCase();
        const byEmailLower = await getDocs(query(usersCol, where("email", "==", lower)));
        if (!byEmailLower.empty) {
            return { id: byEmailLower.docs[0].id, ...sanitizeData(byEmailLower.docs[0].data()) };
        }
        if (lower !== clean) {
            const byEmailExact = await getDocs(query(usersCol, where("email", "==", clean)));
            if (!byEmailExact.empty) {
                return { id: byEmailExact.docs[0].id, ...sanitizeData(byEmailExact.docs[0].data()) };
            }
        }
        return null;
    },
    async getById(userId: string) {
        if (!userId || userId.startsWith('demo-')) return null;
        const snap = await getDoc(doc(firestore, "users", userId));
        if (!snap.exists()) return null;
        return { id: snap.id, ...sanitizeData(snap.data()) };
    },
    async initAdminIfNeeded() {
        try {
            const q = query(collection(firestore, "users"), where("role", "==", "admin"));
            const snapshot = await getDocs(q);
            if (snapshot.empty) {
                const adminId = 'default-admin';
                await setDoc(doc(firestore, "users", adminId), {
                    id: adminId, username: 'admin', password: 'admin123', fullName: 'المدير العام', role: 'admin', isActive: true,
                    permissions: ['manage_users', 'view_dashboard', 'view_products', 'manage_products', 'manage_branches', 'record_sales', 'view_reports', 'manage_settlements', 'print_labels', 'manage_settings', 'manage_database']
                });
            }
        } catch (e) {
            console.warn("initAdminIfNeeded fallback:", e);
        }
    },
    async getAdminPassword() {
        return safeDbCall(async () => {
            const q = query(collection(firestore, "users"), where("role", "==", "admin"), limit(1));
            const snapshot = await getDocs(q);
            return snapshot.empty ? null : snapshot.docs[0].data().password;
        });
    },
    async setAdminPassword(newPassword: string) {
        return safeDbCall(async () => {
            const q = query(collection(firestore, "users"), where("role", "==", "admin"), limit(1));
            const snapshot = await getDocs(q);
            if (!snapshot.empty) await updateDoc(doc(firestore, "users", snapshot.docs[0].id), { password: newPassword });
        });
    },
    async updateUserPassword(userId: string, newPassword: string) {
        return safeDbCall(async () => { await updateDoc(doc(firestore, "users", userId), { password: newPassword }); });
    },
    async updateProfile(userId: string, data: { fullName: string }) {
        return safeDbCall(async () => { await updateDoc(doc(firestore, "users", userId), data); });
    }
  },
  users: {
      async getAll() {
          return safeDbCall(async () => {
              const snapshot = await getDocs(collection(firestore, "users"));
              return snapshotToArray(snapshot);
          }, []);
      },
      async upsert(user: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "users", user.id), user); }); },
      async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "users", id)); }); },
      async updateLastLogin(id: string) { return safeDbCall(async () => { await updateDoc(doc(firestore, "users", id), { lastLogin: new Date().toISOString() }); }); }
  },
  logs: {
      async add(log: any) { return safeDbCall(async () => { await addDoc(collection(firestore, "activity_logs"), { ...log, timestamp: new Date().toISOString() }); }); },
      async getAll(limitCount = 100) {
          return safeDbCall(async () => {
              const q = query(collection(firestore, "activity_logs"), orderBy("timestamp", "desc"), limit(limitCount));
              const snapshot = await getDocs(q);
              return snapshotToArray(snapshot);
          }, []);
      }
  },
  settings: {
    async get() {
      return safeDbCall(async () => {
          const docSnap = await getDoc(doc(firestore, "settings", "global"));
          return docSnap.exists() ? docSnap.data() : { orgName: 'مؤسسة المدير برو التجارية' };
      }, { orgName: 'مؤسسة المدير برو التجارية' });
    },
    async upsert(data: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "settings", "global"), data); }); }
  },
  products: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "products"))), []); },
    async upsert(product: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "products", product.id), product); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "products", id)); }); }
  },
  expenses: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "expenses"), orderBy("date", "desc")))), []); },
    async upsert(expense: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "expenses", expense.id), expense); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "expenses", id)); }); }
  },
  expenseCategories: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "expenseCategories"))), []); },
    async upsert(category: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "expenseCategories", category.id), category); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "expenseCategories", id)); }); }
  },
  promotions: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "promotions"))), []); },
    async upsert(promotion: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "promotions", promotion.id), promotion); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "promotions", id)); }); }
  },
  returns: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "returns"))), []); },
    async add(returnRecord: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "returns", returnRecord.id), returnRecord); }); },
    async getByDateRange(startDate: string, endDate: string) {
      return safeDbCall(async () => {
        const q = query(collection(firestore, "returns"), where("date", ">=", startDate), where("date", "<=", endDate));
        return snapshotToArray(await getDocs(q));
      }, []);
    }
  },
  activityLogs: {
    async add(log: any) { return safeDbCall(async () => { await addDoc(collection(firestore, "activity_logs"), { ...log, timestamp: new Date().toISOString() }); }); },
    async getAll(limitCount = 100) {
        return safeDbCall(async () => {
            const q = query(collection(firestore, "activity_logs"), orderBy("timestamp", "desc"), limit(limitCount));
            const snapshot = await getDocs(q);
            return snapshotToArray(snapshot);
        }, []);
    },
    async clear() {
        return safeDbCall(async () => {
            const batch = writeBatch(firestore);
            const snapshot = await getDocs(collection(firestore, "activity_logs"));
            snapshot.docs.forEach(d => batch.delete(d.ref));
            await batch.commit();
        });
    }
  },
  customers: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "customers"))), []); },
    async upsert(customer: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "customers", customer.id), customer); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "customers", id)); }); }
  },
  customerTransactions: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "customer_transactions"), orderBy("date", "desc")))), []); },
    async upsert(tx: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "customer_transactions", tx.id), tx); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "customer_transactions", id)); }); }
  },
  posPoints: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "pos_points"))), []); },
    async upsert(pos: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "pos_points", pos.id), pos); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "pos_points", id)); }); }
  },
  networks: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "networks"))), []); },
    async upsert(network: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "networks", network.id), network); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "networks", id)); }); }
  },
  cashiers: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "cashiers"))), []); },
    async upsert(cashier: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "cashiers", cashier.id), cashier); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "cashiers", id)); }); }
  },
  settlements: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "settlements"), orderBy("date", "desc")))), []); },
    async upsert(settlement: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "settlements", settlement.id), settlement); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "settlements", id)); }); }
  },
  priceGroups: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "price_groups"), orderBy("date", "desc")))), []); },
    async upsert(group: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "price_groups", group.id), group); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "price_groups", id)); }); }
  },
  units: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "units"))), []); },
    async upsert(unit: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "units", unit.id), unit); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "units", id)); }); }
  },
  lists: {
      async getAll() { 
          return safeDbCall(async () => {
              const snapshot = await getDocs(query(collection(firestore, "lists"), orderBy("date", "desc")));
              const arr = snapshotToArray(snapshot);
              return arr.filter((item: any) => !item.docType);
          }, []); 
      },
      async upsert(list: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "lists", list.id), list); }); },
      async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "lists", id)); }); },
      async updateRowDismissed(listId: string, rowId: string | undefined, productCode?: string, expiryDate?: string) {
          return safeDbCall(async () => {
              if (!listId) throw new Error("listId is missing");
              const docRef = doc(firestore, "lists", listId);
              const docSnap = await getDoc(docRef);
              if (docSnap.exists()) {
                  const data = docSnap.data();
                  const updatedRows = data.rows.map((r: any) => {
                      if (rowId && r.id === rowId) return { ...r, isDismissed: true };
                      if (!rowId && productCode && expiryDate && r.code === productCode && r.expiryDate === expiryDate) return { ...r, isDismissed: true };
                      return r;
                  });
                  await updateDoc(docRef, { rows: updatedRows });
              } else {
                  throw new Error("List document does not exist");
              }
          });
      },
      async updateRowsDismissedBatch(items: Array<{ listId: string; rowId?: string; productCode?: string; expiryDate?: string }>) {
          return safeDbCall(async () => {
              if (!items || items.length === 0) return;
              const byList = new Map<string, Array<{ rowId?: string; productCode?: string; expiryDate?: string }>>();
              items.forEach(item => {
                  if (!item.listId) return;
                  const arr = byList.get(item.listId) || [];
                  arr.push(item);
                  byList.set(item.listId, arr);
              });

              await Promise.all(
                  Array.from(byList.entries()).map(async ([listId, targets]) => {
                      const docRef = doc(firestore, "lists", listId);
                      const docSnap = await getDoc(docRef);
                      if (!docSnap.exists()) return;
                      const data = docSnap.data();
                      const rows = Array.isArray(data.rows) ? data.rows : [];
                      const updatedRows = rows.map((r: any) => {
                          const matched = targets.some(t =>
                              (t.rowId && r.id === t.rowId) ||
                              (!t.rowId && t.productCode && t.expiryDate && r.code === t.productCode && r.expiryDate === t.expiryDate)
                          );
                          return matched ? { ...r, isDismissed: true } : r;
                      });
                      await updateDoc(docRef, { rows: updatedRows });
                  })
              );
          });
      }
  },
  tagLists: {
    async getAll() { 
        return safeDbCall(async () => {
            const snapshot = await getDocs(query(collection(firestore, "lists"), orderBy("date", "desc")));
            const arr = snapshotToArray(snapshot);
            return arr.filter((item: any) => item.docType === 'tag_list');
        }, []); 
    },
    async upsert(tagList: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "lists", tagList.id), { ...tagList, docType: 'tag_list' }); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "lists", id)); }); }
  },
  offerLists: {
    async getAll() { 
        return safeDbCall(async () => {
            const snapshot = await getDocs(query(collection(firestore, "lists"), orderBy("date", "desc")));
            const arr = snapshotToArray(snapshot);
            return arr.filter((item: any) => item.docType === 'offer_list');
        }, []); 
    },
    async upsert(offerList: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "lists", offerList.id), { ...offerList, docType: 'offer_list' }); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "lists", id)); }); }
  },
  catalogs: {
    async getAll() { 
        return safeDbCall(async () => {
            const snapshot = await getDocs(query(collection(firestore, "lists"), orderBy("date", "desc")));
            const arr = snapshotToArray(snapshot);
            return arr.filter((item: any) => item.docType === 'catalog');
        }, []); 
    },
    async get(id: string) { 
        return safeDbCall(async () => {
            const docSnap = await getDoc(doc(firestore, "lists", id));
            return docSnap.exists() && docSnap.data().docType === 'catalog' ? { id: docSnap.id, ...docSnap.data() } : null;
        }, null);
    },
    async upsert(cat: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "lists", cat.id), { ...cat, docType: 'catalog' }); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "lists", id)); }); }
  },
  inventoryAudits: {
    async getAll() {
        return safeDbCall(async () => {
            const snapshot = await getDocs(query(collection(firestore, "lists"), orderBy("date", "desc")));
            const arr = snapshotToArray(snapshot);
            return arr.filter((item: any) => item.docType === 'inventory_audit');
        }, []);
    },
    async upsert(audit: any) {
        return safeDbCall(async () => {
            const cleanPayload = JSON.parse(JSON.stringify({ ...audit, docType: 'inventory_audit' }));
            await setDoc(doc(firestore, "lists", audit.id), cleanPayload);
        });
    },
    async delete(id: string) {
        return safeDbCall(async () => {
            await deleteDoc(doc(firestore, "lists", id));
        });
    }
  },
  branches: {
      async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "branches"))), []); },
      async upsert(branch: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "branches", branch.id), branch); }); },
      async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "branches", id)); }); }
  },
  suppliers: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(collection(firestore, "suppliers"))), []); },
    async upsert(supplier: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "suppliers", supplier.id), supplier); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "suppliers", id)); }); }
  },
  supplierTransactions: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "supplier_transactions"), orderBy("date", "desc")))), []); },
    async upsert(tx: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "supplier_transactions", tx.id), tx); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "supplier_transactions", id)); }); }
  },
  purchaseOrders: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "purchase_orders"), orderBy("date", "desc")))), []); },
    async upsert(po: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "purchase_orders", po.id), po); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "purchase_orders", id)); }); }
  },
  shifts: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "shifts"), orderBy("startTime", "desc")))), []); },
    async upsert(shift: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "shifts", shift.id), shift); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "shifts", id)); }); }
  },
  dailySales: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "daily_sales"), orderBy("date", "desc")))), []); },
    async upsert(sale: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "daily_sales", sale.id), sale); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "daily_sales", id)); }); },
    async deleteByBranch(branchId: string) {
        return safeDbCall(async () => {
            const q = query(collection(firestore, "daily_sales"));
            const snapshot = await getDocs(q);
            const batch = writeBatch(firestore);
            snapshot.docs.forEach(d => { if (d.data().branchId === branchId) batch.delete(d.ref); });
            await batch.commit();
        });
    },
    async deleteMany(ids: string[]) {
        return safeDbCall(async () => {
            const batch = writeBatch(firestore);
            ids.forEach(id => batch.delete(doc(firestore, "daily_sales", id)));
            await batch.commit();
        });
    }
  },
  heldOrders: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "held_orders"), orderBy("date", "desc")))), []); },
    async upsert(order: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "held_orders", order.id), order); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "held_orders", id)); }); }
  },
  customerTrusts: {
    async getAll() { return safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "customer_trusts"), orderBy("date", "desc")))), []); },
    async upsert(trust: any) { return safeDbCall(async () => { await setDoc(doc(firestore, "customer_trusts", trust.id), trust); }); },
    async delete(id: string) { return safeDbCall(async () => { await deleteDoc(doc(firestore, "customer_trusts", id)); }); }
  },
  frozenChickenBoards: {
    async getAll() {
      const LOCAL_KEY = 'sf_frozen_chicken_boards_v1';
      let localData: any[] = [];
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        if (raw) localData = JSON.parse(raw);
      } catch {}
      try {
        const remoteData = await safeDbCall(async () => snapshotToArray(await getDocs(query(collection(firestore, "frozen_chicken_boards"), orderBy("date", "desc")))), []);
        if (Array.isArray(remoteData) && remoteData.length > 0) {
          const mergedMap = new Map<string, any>();
          localData.forEach(item => mergedMap.set(item.id, item));
          remoteData.forEach(item => mergedMap.set(item.id, item));
          const merged = Array.from(mergedMap.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
          try { localStorage.setItem(LOCAL_KEY, JSON.stringify(merged)); } catch {}
          return merged;
        }
      } catch (e) {
        console.warn("frozenChickenBoards offline fallback:", e);
      }
      return localData;
    },
    async upsert(board: any) {
      const LOCAL_KEY = 'sf_frozen_chicken_boards_v1';
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        const list: any[] = raw ? JSON.parse(raw) : [];
        const idx = list.findIndex(b => b.id === board.id);
        if (idx >= 0) list[idx] = board;
        else list.unshift(board);
        localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
      } catch {}
      return safeDbCall(async () => { await setDoc(doc(firestore, "frozen_chicken_boards", board.id), board); });
    },
    async delete(id: string) {
      const LOCAL_KEY = 'sf_frozen_chicken_boards_v1';
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        const list: any[] = raw ? JSON.parse(raw) : [];
        localStorage.setItem(LOCAL_KEY, JSON.stringify(list.filter(b => b.id !== id)));
      } catch {}
      return safeDbCall(async () => { await deleteDoc(doc(firestore, "frozen_chicken_boards", id)); });
    }
  }
};

