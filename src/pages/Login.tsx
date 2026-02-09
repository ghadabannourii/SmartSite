import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Building2, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/auth-store';
import { demoUsers, type UserRole } from '@/data/demo-data';
import ConstructionScene from '@/components/3d/ConstructionScene';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { login, loginAsRole } = useAuthStore();
  const navigate = useNavigate();

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    login(email, password);
    navigate('/dashboard');
  };

  const handleQuickLogin = (role: UserRole) => {
    loginAsRole(role);
    if (role === 'subcontractor') navigate('/portal/projects');
    else if (role === 'client') navigate('/client/overview');
    else navigate('/dashboard');
  };

  return (
    <div className="min-h-screen flex">
      {/* Left - 3D Scene */}
      <div className="hidden lg:flex flex-1 relative items-center justify-center overflow-hidden">
        <ConstructionScene className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-r from-background/20 to-background/80" />
        <div className="relative z-10 p-12 max-w-md">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}>
            <div className="flex items-center gap-2.5 mb-8">
              <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <span className="text-2xl font-bold gradient-text">SMARTSITE</span>
            </div>
            <h2 className="text-3xl font-bold mb-3">AI Construction Intelligence</h2>
            <p className="text-muted-foreground leading-relaxed">Monitor, predict, and optimize your construction sites with enterprise-grade AI.</p>
          </motion.div>
        </div>
      </div>

      {/* Right - Form */}
      <div className="w-full lg:w-[480px] flex flex-col justify-center px-8 lg:px-12 py-12 bg-background">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <Building2 className="w-6 h-6 text-primary" />
            <span className="text-xl font-bold gradient-text">SMARTSITE</span>
          </div>

          <h1 className="text-2xl font-bold mb-1">Welcome back</h1>
          <p className="text-muted-foreground text-sm mb-8">Sign in to your account to continue</p>

          <form onSubmit={handleLogin} className="space-y-4 mb-8">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Email</label>
              <Input
                type="email"
                placeholder="alex@smartsite.ai"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="h-11 bg-muted/50 border-border"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Password</label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="h-11 bg-muted/50 border-border pr-10"
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="rounded border-border" />
                <span className="text-muted-foreground">Remember me</span>
              </label>
              <button type="button" className="text-sm text-primary hover:underline">Forgot password?</button>
            </div>
            <Button type="submit" className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground">
              Sign in <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
            <div className="relative flex justify-center"><span className="px-3 bg-background text-xs text-muted-foreground">Quick Demo Access</span></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { role: 'super-admin' as UserRole, label: 'Super Admin' },
              { role: 'director' as UserRole, label: 'Director' },
              { role: 'subcontractor' as UserRole, label: 'Subcontractor' },
              { role: 'client' as UserRole, label: 'Client' },
            ].map(({ role, label }) => (
              <button
                key={role}
                onClick={() => handleQuickLogin(role)}
                className="px-3 py-2.5 rounded-xl border border-border text-sm hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground"
              >
                {label}
              </button>
            ))}
          </div>

          <p className="text-center text-sm text-muted-foreground mt-8">
            Don't have an account?{' '}
            <Link to="/register" className="text-primary hover:underline">Sign up</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
