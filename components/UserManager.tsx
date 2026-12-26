
import React, { useState, useEffect } from 'react';
import { User, Branch, Permission, ActivityLog } from '../types';
import { db } from '../services/supabase';
import { useNotification, useConfirm } from './Notifications';
import { isSuperOwnerUser, SUPER_OWNER_EMAIL } from '../utils/workspaceContext';
import { 
  Users, Plus, Trash2, Edit2, Shield, Key, Save, X, Loader2, 
  Search, CheckCircle2, History, UserCog, Building, Lock, Crown, Mail
} from 'lucide-react';

interface UserManagerProps {
  currentUser: User;
  branches: Branch[];
}

const ALL_PERMISSIONS: { key: Permission, label: string }[] = [
  { key: 'view_dashboard', label: 'عرض لوحة التحكم' },
  { key: 'view_products', label: 'عرض المنتجات (قراءة فقط)' },
  { key: 'manage_products', label: 'إدارة المنتجات (إضافة/تعديل/حذف)' },
  { key: 'record_sales', label: 'تسجيل المبيعات اليومية' },
  { key: 'view_reports', label: 'الاطلاع على التقارير' },
  { key: 'view_advanced_reports', label: 'الاطلاع على التقارير المتقدمة' },
  { key: 'manage_settlements', label: 'إدارة التسويات' },
  { key: 'print_labels', label: 'طباعة الملصقات' },
  { key: 'manage_branches', label: 'إدارة الفروع' },
  { key: 'manage_users', label: 'إدارة المستخدمين' },
  { key: 'manage_settings', label: 'الإعدادات العامة' },
  { key: 'manage_database', label: 'إدارة قاعدة البيانات' },
  { key: 'manage_returns', label: 'إدارة المرتجعات' },
  { key: 'manage_expenses', label: 'إدارة المصروفات' },
  { key: 'manage_customers', label: 'إدارة العملاء' },
  { key: 'manage_suppliers', label: 'إدارة الموردين' },
  { key: 'manage_purchase_orders', label: 'إدارة أوامر الشراء' },
];

export const UserManager: React.FC<UserManagerProps> = ({ currentUser, branches }) => {
  const { notify } = useNotification();
  const { confirm } = useConfirm();
  const [activeTab, setActiveTab] = useState<'users' | 'logs'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  // Form State
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'admin' | 'user'>('user');
  const [branchId, setBranchId] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>([]);

  useEffect(() => {
    fetchUsers();
    if (activeTab === 'logs') fetchLogs();
  }, [activeTab]);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
        const data = await db.users.getAll();
        setUsers(data as User[]);
    } catch (e) { console.error(e); }
    finally { setIsLoading(false); }
  };

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
        const data = await db.logs.getAll(50); // Get last 50 logs
        setLogs(data as ActivityLog[]);
    } catch (e) { console.error(e); }
    finally { setIsLoading(false); }
  };

  const handleOpenModal = (user?: User) => {
    if (user) {
        if (isSuperOwnerUser(user) && !isSuperOwnerUser(currentUser)) {
            notify('لا يمكن تعديل حساب مالك التطبيق إلا من خلال المالك نفسه', 'warning');
            return;
        }
        setEditingUser(user);
        setUsername(user.username);
        setEmail(user.email || (isSuperOwnerUser(user) ? SUPER_OWNER_EMAIL : ''));
        setPassword(user.password || ''); // Warning: In real app, don't fill password
        setFullName(user.fullName);
        setRole(isSuperOwnerUser(user) ? 'admin' : user.role);
        setBranchId(user.branchId || '');
        setSelectedPermissions(user.permissions || []);
    } else {
        setEditingUser(null);
        setUsername('');
        setEmail('');
        setPassword('');
        setFullName('');
        setRole('user');
        setBranchId('');
        setSelectedPermissions(['view_dashboard', 'record_sales']); // Default perms
    }
    setIsModalOpen(true);
  };

  const togglePermission = (perm: Permission) => {
      setSelectedPermissions(prev => 
          prev.includes(perm) ? prev.filter(p => p !== perm) : [...prev, perm]
      );
  };

  const handleSave = async () => {
      if (!username || !fullName) { notify('يرجى ملء اسم المستخدم والاسم الكامل', 'warning'); return; }
      const cleanEmail = email.trim().toLowerCase();
      const cleanUsername = username.trim().toLowerCase();
      const hasNewPassword = password.trim().length > 0;
      if (!editingUser && !hasNewPassword && !cleanEmail) {
          notify('كلمة المرور أو بريد Google مطلوب للمستخدم الجديد', 'warning');
          return;
      }

      const editingFixedOwner = Boolean(editingUser && isSuperOwnerUser(editingUser));
      if (editingFixedOwner && !isSuperOwnerUser(currentUser)) {
          notify('لا يمكن تعديل حساب مالك التطبيق إلا من خلال المالك نفسه', 'warning');
          return;
      }
      if (!editingFixedOwner && (cleanEmail === SUPER_OWNER_EMAIL || cleanUsername === SUPER_OWNER_EMAIL)) {
          notify('لا يمكن استخدام بريد مالك التطبيق لحساب آخر', 'warning');
          return;
      }

      const finalRole: 'admin' | 'user' = editingFixedOwner ? 'admin' : role;
      const finalEmail = editingFixedOwner ? SUPER_OWNER_EMAIL : (cleanEmail || undefined);

      const userId = editingUser ? editingUser.id : crypto.randomUUID();
      const resolvedPassword = editingUser
          ? (hasNewPassword ? password : editingUser.password)
          : (hasNewPassword ? password : undefined);
      const userData: User = {
          id: userId,
          username,
          email: finalEmail,
          password: resolvedPassword,
          fullName,
          role: finalRole,
          isOwner: editingFixedOwner || finalEmail === SUPER_OWNER_EMAIL,
          branchId: finalRole === 'admin' ? undefined : (branchId || undefined),
          permissions: finalRole === 'admin' ? ALL_PERMISSIONS.map(p => p.key) : selectedPermissions,
          isActive: true
      };

      try {
          await db.users.upsert(userData);
          
          await db.logs.add({
              userId: currentUser.id,
              username: currentUser.username,
              action: editingUser ? 'UPDATE_USER' : 'CREATE_USER',
              details: `تم ${editingUser ? 'تحديث' : 'إنشاء'} المستخدم: ${username}`
          });

          fetchUsers();
          setIsModalOpen(false);
          notify(editingUser ? 'تم تحديث بيانات المستخدم بنجاح' : 'تم إنشاء المستخدم بنجاح', 'success');
      } catch (e) {
          notify('حدث خطأ أثناء حفظ المستخدم', 'error');
      }
  };

  const handleDelete = async (user: User) => {
      if (isSuperOwnerUser(user)) {
          notify('لا يمكن حذف حساب مالك التطبيق المثبّت', 'warning');
          return;
      }
      if (user.id === currentUser.id) { notify('لا يمكنك حذف حسابك الحالي', 'warning'); return; }
      const ok = await confirm({
          title: 'حذف مستخدم',
          message: `هل أنت متأكد من حذف المستخدم "${user.fullName}"؟`,
          confirmLabel: 'حذف المستخدم',
          variant: 'danger'
      });
      if (!ok) return;

      try {
          await db.users.delete(user.id);
          await db.logs.add({
              userId: currentUser.id,
              username: currentUser.username,
              action: 'DELETE_USER',
              details: `تم حذف المستخدم: ${user.username}`
          });
          fetchUsers();
          notify('تم حذف المستخدم', 'info');
      } catch (e) { notify('فشل حذف المستخدم', 'error'); }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 border border-sap-border rounded-sap-m shadow-sm">
            <div>
                <h2 className="text-2xl font-black text-sap-text flex items-center gap-2">
                    <UserCog size={28} className="text-sap-primary" /> إدارة المستخدمين والصلاحيات
                </h2>
                <p className="text-xs text-sap-text-variant font-bold mt-1">التحكم في الوصول، توزيع الفروع، ومراقبة النشاط</p>
            </div>
            <div className="flex gap-2">
                <button 
                  onClick={() => setActiveTab('users')} 
                  className={`px-6 py-2 rounded-sap-s text-xs font-black flex items-center gap-2 transition-all ${activeTab === 'users' ? 'bg-sap-primary text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                    <Users size={16}/> المستخدمين
                </button>
                <button 
                  onClick={() => setActiveTab('logs')} 
                  className={`px-6 py-2 rounded-sap-s text-xs font-black flex items-center gap-2 transition-all ${activeTab === 'logs' ? 'bg-sap-primary text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                    <History size={16}/> سجل العمليات
                </button>
            </div>
        </div>

        {activeTab === 'users' && (
            <div className="space-y-4">
                <div className="flex justify-end">
                    <button onClick={() => handleOpenModal()} className="bg-sap-primary text-white px-6 py-2 rounded-sap-s font-black text-xs flex items-center gap-2 shadow-sm hover:bg-sap-primary-hover">
                        <Plus size={16}/> إضافة مستخدم جديد
                    </button>
                </div>

                <div className="bg-white border border-sap-border rounded-sap-m overflow-hidden shadow-sm">
                    <table className="w-full text-right text-sm">
                        <thead className="bg-sap-shell text-white font-black text-[11px] uppercase">
                            <tr>
                                <th className="p-4">اسم المستخدم</th>
                                <th className="p-4">الاسم الكامل</th>
                                <th className="p-4">الدور</th>
                                <th className="p-4">الفرع المرتبط</th>
                                <th className="p-4">آخر دخول</th>
                                <th className="p-4 text-center">التحكم</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-sap-border font-bold">
                            {users.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-16 text-center">
                                        <div className="flex flex-col items-center justify-center text-gray-400">
                                            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
                                                <Users size={24} className="text-gray-300" />
                                            </div>
                                            <p className="text-base font-bold text-gray-500 mb-1">لا يوجد مستخدمين</p>
                                            <p className="text-xs">لم يتم العثور على أي مستخدمين.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                users.map(user => {
                                    const isOwnerRow = isSuperOwnerUser(user);
                                    return (
                                    <tr key={user.id} className="hover:bg-sap-highlight/20 transition-colors">
                                        <td className="p-4">
                                            <div className="font-mono text-sap-primary">{user.username}</div>
                                            {user.email && user.email !== user.username && (
                                                <div className="text-[11px] font-mono text-gray-400 mt-0.5">{user.email}</div>
                                            )}
                                        </td>
                                        <td className="p-4">{user.fullName}</td>
                                        <td className="p-4">
                                            {isOwnerRow ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] bg-amber-100 text-amber-800 border border-amber-200">
                                                    <Crown size={12} /> مالك التطبيق
                                                </span>
                                            ) : (
                                                <span className={`px-2 py-1 rounded text-[10px] ${user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>
                                                    {user.role === 'admin' ? 'مدير عام' : 'مستخدم'}
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-4">
                                            {user.role === 'admin' || isOwnerRow ? 
                                                <span className="text-gray-400 text-xs">كل الفروع</span> : 
                                                (branches.find(b => b.id === user.branchId)?.name || <span className="text-red-500">غير محدد</span>)
                                            }
                                        </td>
                                        <td className="p-4 text-xs font-mono text-gray-500">
                                            {user.lastLogin ? new Date(user.lastLogin).toLocaleString('ar-SA') : '-'}
                                        </td>
                                        <td className="p-4 flex justify-center gap-2">
                                            <button onClick={() => handleOpenModal(user)} className="p-2 text-sap-text-variant hover:text-sap-primary hover:bg-sap-highlight rounded"><Edit2 size={16}/></button>
                                            {!isOwnerRow && (
                                                <button onClick={() => handleDelete(user)} className="p-2 text-red-500 hover:bg-red-50 rounded"><Trash2 size={16}/></button>
                                            )}
                                        </td>
                                    </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {activeTab === 'logs' && (
            <div className="bg-white border border-sap-border rounded-sap-m overflow-hidden shadow-sm">
                 <table className="w-full text-right text-sm">
                    <thead className="bg-gray-100 text-gray-600 font-black text-[11px] uppercase border-b border-sap-border">
                        <tr>
                            <th className="p-4">التوقيت</th>
                            <th className="p-4">المستخدم</th>
                            <th className="p-4">الحدث</th>
                            <th className="p-4">التفاصيل</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-sap-border font-medium">
                        {logs.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="p-16 text-center">
                                    <div className="flex flex-col items-center justify-center text-gray-400">
                                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
                                            <History size={24} className="text-gray-300" />
                                        </div>
                                        <p className="text-base font-bold text-gray-500 mb-1">لا يوجد سجل عمليات</p>
                                        <p className="text-xs">لم يتم العثور على أي عمليات مسجلة.</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            logs.map(log => (
                                <tr key={log.id} className="hover:bg-gray-50">
                                    <td className="p-4 font-mono text-xs text-gray-500">{new Date(log.timestamp).toLocaleString('ar-SA')}</td>
                                    <td className="p-4 font-bold text-sap-primary">{log.user}</td>
                                    <td className="p-4 font-bold text-xs uppercase">{log.action}</td>
                                    <td className="p-4 text-xs text-gray-600">{log.details}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                 </table>
            </div>
        )}

        {/* Create/Edit Modal */}
        {isModalOpen && (
            <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white w-full max-w-2xl rounded-sap-m shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                    <div className="p-4 bg-sap-primary text-white flex justify-between items-center font-black">
                        <h3>{editingUser ? 'تعديل بيانات المستخدم' : 'إنشاء حساب جديد'}</h3>
                        <button onClick={() => setIsModalOpen(false)}><X size={20}/></button>
                    </div>
                    
                    <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-xs font-black text-gray-500">اسم المستخدم (للدخول)</label>
                                <input type="text" value={username} onChange={e => setUsername(e.target.value)} className="w-full font-bold" disabled={!!editingUser} />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-black text-gray-500">الاسم الكامل (للموظف)</label>
                                <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} className="w-full font-bold" />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-black text-gray-500">البريد الإلكتروني (لدخول Google)</label>
                                <div className="relative">
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={e => setEmail(e.target.value)}
                                        disabled={Boolean(editingUser && isSuperOwnerUser(editingUser))}
                                        className="w-full font-bold pl-8 text-left"
                                        placeholder="user@gmail.com"
                                    />
                                    <Mail size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400"/>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-black text-gray-500">كلمة المرور</label>
                                <div className="relative">
                                    <input type="text" value={password} onChange={e => setPassword(e.target.value)} className="w-full font-bold pl-8" placeholder={editingUser ? 'اتركه فارغاً للإبقاء على الحالية' : 'اختياري عند ربط Google'} />
                                    <Lock size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400"/>
                                </div>
                            </div>
                            <div className="space-y-1 md:col-span-2">
                                <label className="text-xs font-black text-gray-500">نوع الحساب</label>
                                <select
                                    value={role}
                                    onChange={e => setRole(e.target.value as any)}
                                    disabled={Boolean(editingUser && isSuperOwnerUser(editingUser))}
                                    className="w-full font-bold bg-gray-50 disabled:opacity-60"
                                >
                                    <option value="user">مستخدم (موظف/كاشير)</option>
                                    <option value="admin">مدير (Admin)</option>
                                </select>
                                {editingUser && isSuperOwnerUser(editingUser) && (
                                    <p className="text-[11px] font-bold text-amber-700 mt-1 flex items-center gap-1">
                                        <Crown size={12} /> حساب مالك التطبيق المثبّت ({SUPER_OWNER_EMAIL}) — صلاحيات كاملة دائمة.
                                    </p>
                                )}
                            </div>
                        </div>

                        {role === 'user' && (
                            <div className="space-y-1 bg-sap-highlight/20 p-4 rounded border border-sap-primary/20">
                                <label className="text-xs font-black text-sap-primary flex items-center gap-2"><Building size={14}/> الفرع المرتبط (إلزامي للمستخدمين)</label>
                                <select value={branchId} onChange={e => setBranchId(e.target.value)} className="w-full font-bold">
                                    <option value="">-- اختر الفرع --</option>
                                    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                                </select>
                                <p className="text-[10px] text-gray-500 mt-1">سيرى المستخدم فقط البيانات (مبيعات/تسويات) الخاصة بهذا الفرع.</p>
                            </div>
                        )}

                        {role === 'user' && (
                            <div className="space-y-3">
                                <label className="text-xs font-black text-gray-500 flex items-center gap-2"><Shield size={14}/> صلاحيات الوصول</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {ALL_PERMISSIONS.map(perm => (
                                        <label key={perm.key} className={`flex items-center gap-2 p-2 rounded cursor-pointer border ${selectedPermissions.includes(perm.key) ? 'bg-sap-primary/10 border-sap-primary' : 'bg-gray-50 border-transparent hover:bg-gray-100'}`}>
                                            <input 
                                                type="checkbox" 
                                                checked={selectedPermissions.includes(perm.key)}
                                                onChange={() => togglePermission(perm.key)}
                                                className="accent-sap-primary w-4 h-4"
                                            />
                                            <span className="text-xs font-bold">{perm.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="p-4 border-t border-sap-border flex justify-end gap-2 bg-gray-50">
                        <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-200 rounded">إلغاء</button>
                        <button onClick={handleSave} className="px-6 py-2 bg-sap-primary text-white rounded font-black text-xs hover:bg-sap-primary-hover shadow-sm">حفظ التغييرات</button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};
