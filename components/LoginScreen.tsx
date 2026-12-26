import React, { useState, useEffect } from 'react';
import { Lock, User, Crown, ArrowRight, Loader2, ShieldCheck, Check, Fingerprint, Eye, EyeOff } from 'lucide-react';

interface LoginScreenProps {
  onLogin: (username: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  onGoogleLogin: () => Promise<{ success: boolean; error?: string }>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, onGoogleLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberUsername, setRememberUsername] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  // استرجاع المعرف فقط عند التحميل وحذف أي كلمة مرور قديمة محفوظة نصياً
  useEffect(() => {
    try {
      localStorage.removeItem('sf_saved_password');
      const savedUser = localStorage.getItem('sf_saved_username');
      if (savedUser) {
        setUsername(savedUser);
        setRememberUsername(true);
      }
    } catch {
      // ignore storage issues
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('يرجى إدخال اسم المستخدم وكلمة المرور.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const result = await onLogin(cleanUser, password);
      if (!result.success) {
        setError(result.error || 'بيانات الدخول غير صحيحة، يرجى التأكد من اسم المستخدم وكلمة المرور.');
        setLoading(false);
      } else {
        try {
          localStorage.removeItem('sf_saved_password');
          if (rememberUsername) {
            localStorage.setItem('sf_saved_username', cleanUser);
          } else {
            localStorage.removeItem('sf_saved_username');
          }
        } catch {
          // ignore storage issues
        }
      }
    } catch {
      setError('تعذّر الاتصال بقاعدة البيانات للتحقق من بيانات الدخول.');
      setLoading(false);
    }
  };

  const handleGoogleSubmit = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const result = await onGoogleLogin();
      if (!result.success) {
        setError(result.error || 'تعذّر تسجيل الدخول بحساب Google، يرجى المحاولة مرة أخرى.');
        setGoogleLoading(false);
      }
    } catch {
      setError('حدث خطأ أثناء تسجيل الدخول بحساب Google.');
      setGoogleLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center bg-[#FAFAFC] p-4 font-sans relative overflow-hidden"
      dir="rtl"
    >
      <div className="bg-white w-full max-w-[408px] rounded-[24px] shadow-[0_12px_40px_-14px_rgba(0,0,0,0.08)] overflow-hidden border border-[#EEEEEE] relative z-10">
        {/* Header */}
        <div className="pt-10 pb-5 px-8 text-center">
          <div className="w-16 h-16 bg-[#111111] rounded-full mx-auto flex items-center justify-center shadow-[0_6px_20px_-6px_rgba(17,17,17,0.35)] mb-4 transition-transform duration-300 hover:scale-[1.03]">
            <Crown size={28} className="text-white" fill="currentColor" />
          </div>
          <h1 className="text-2xl font-black text-[#111111] tracking-tight">StoreFlow Manager</h1>
          <p className="text-xs font-medium text-[#777777] mt-1.5">
            بوابة الدخول الموحّدة لجميع الأقسام والفروع
          </p>
        </div>

        {/* Form */}
        <div className="p-8 pt-2">
          <div className="mb-5 text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#F7F7FA] rounded-full border border-[#EEEEEE]">
              <ShieldCheck size={14} className="text-[#16A34A]" />
              <span className="text-[11px] font-bold text-[#777777]">تسجيل دخول موحّد ومستمر</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSubmit}
            disabled={loading || googleLoading}
            className="w-full py-3.5 px-4 bg-white hover:bg-[#F7F7FA] active:bg-[#EFEFF3] text-[#111111] border border-[#E2E2E8] rounded-2xl font-bold text-sm shadow-[0_4px_14px_-6px_rgba(0,0,0,0.08)] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 focus:outline-none focus:ring-4 focus:ring-black/5 disabled:opacity-70 disabled:hover:translate-y-0"
          >
            {googleLoading ? (
              <Loader2 size={18} className="animate-spin text-[#111111]" />
            ) : (
              <>
                <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>تسجيل الدخول بحساب Google</span>
              </>
            )}
          </button>

          <div className="relative my-5 flex items-center justify-center">
            <div className="w-full border-t border-[#EEEEEE]" />
            <span className="bg-white px-3 text-[11px] font-bold text-[#999999] whitespace-nowrap">
              أو بالمعرف الوظيفي وكلمة المرور
            </span>
            <div className="w-full border-t border-[#EEEEEE]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#111111] mr-1 block">
                المعرف الوظيفي أو البريد الإلكتروني
              </label>
              <div className="relative group">
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#777777] group-focus-within:text-[#111111] transition-colors">
                  <User size={17} />
                </div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  className="w-full pr-11 pl-4 py-3.5 bg-[#F4F4F6] border border-[#EEEEEE] rounded-2xl text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white focus:ring-4 focus:ring-black/5 transition-all font-bold text-sm text-left placeholder:text-[#999999]"
                  placeholder="username"
                  autoFocus
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#111111] mr-1 block">رمز المرور</label>
              <div className="relative group">
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#777777] group-focus-within:text-[#111111] transition-colors">
                  <Lock size={17} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full pr-11 pl-11 py-3.5 bg-[#F4F4F6] border border-[#EEEEEE] rounded-2xl text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white focus:ring-4 focus:ring-black/5 transition-all font-bold text-sm text-left placeholder:text-[#999999]"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#111111] transition-colors"
                  aria-label={showPassword ? 'إخفاء رمز المرور' : 'إظهار رمز المرور'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between px-1 pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer group">
                <div className="relative flex items-center">
                  <input
                    type="checkbox"
                    checked={rememberUsername}
                    onChange={(e) => setRememberUsername(e.target.checked)}
                    className="peer h-4 w-4 cursor-pointer appearance-none rounded-md border border-[#DCDCE0] bg-[#F7F7FA] transition-all focus:outline-none focus:ring-2 focus:ring-black/10 checked:border-[#111111] checked:bg-[#111111]"
                  />
                  <Check
                    size={10}
                    strokeWidth={4}
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100"
                  />
                </div>
                <span className="text-[11.5px] font-semibold text-[#777777] group-hover:text-[#111111] transition-colors">
                  تذكر المعرف الوظيفي
                </span>
              </label>
            </div>

            {error && (
              <div className="p-3 bg-[#FFF1F2] border border-[#FECDD3] rounded-2xl flex items-start gap-2.5 text-[#DC2626] text-xs font-bold animate-in fade-in slide-in-from-top-1">
                <div className="p-1 bg-[#FFE4E6] rounded-full flex-shrink-0 mt-0.5">
                  <Fingerprint size={14} />
                </div>
                <span className="leading-tight">{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full py-3.5 bg-[#111111] hover:bg-[#262626] active:bg-black text-white rounded-2xl font-bold text-sm shadow-[0_8px_20px_-6px_rgba(17,17,17,0.35)] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 focus:outline-none focus:ring-4 focus:ring-black/15 disabled:opacity-70 disabled:hover:translate-y-0"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  دخول للنظام <ArrowRight size={18} className="rotate-180" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#F7F7FA] text-center border-t border-[#EEEEEE] px-6">
          <p className="text-[11px] text-[#777777] font-medium">
            جلسة واحدة آمنة تبقى متصلة حتى تسجيل الخروج اليدوي
          </p>
        </div>
      </div>
    </div>
  );
};
