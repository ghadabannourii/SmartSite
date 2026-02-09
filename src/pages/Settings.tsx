import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import { motion } from 'framer-motion';
import { Settings as SettingsIcon, User, Bell, Shield, Palette } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth-store';

export default function SettingsPage() {
  const { user } = useAuthStore();

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="text-2xl font-bold mb-1">Settings</h1>
          <p className="text-muted-foreground text-sm">Manage your account and platform settings</p>
        </div>

        <GlassCard className="p-6">
          <div className="flex items-center gap-3 mb-6">
            <User className="w-5 h-5 text-primary" />
            <h3 className="font-semibold">Profile</h3>
          </div>
          <div className="grid gap-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-1.5 block">Full Name</label>
                <Input defaultValue={user?.name} className="h-10 bg-muted/50 border-border" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Email</label>
                <Input defaultValue={user?.email} className="h-10 bg-muted/50 border-border" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Role</label>
              <Input defaultValue={user?.role.replace('-', ' ')} disabled className="h-10 bg-muted/30 border-border capitalize" />
            </div>
            <div className="pt-2">
              <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">Save Changes</Button>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="p-6">
          <div className="flex items-center gap-3 mb-6">
            <Bell className="w-5 h-5 text-primary" />
            <h3 className="font-semibold">Notifications</h3>
          </div>
          <div className="space-y-4">
            {['Email notifications', 'Push notifications', 'AI insight alerts', 'Safety alerts', 'Budget warnings'].map(pref => (
              <div key={pref} className="flex items-center justify-between py-2">
                <span className="text-sm">{pref}</span>
                <div className="w-10 h-5 rounded-full bg-primary/20 relative cursor-pointer">
                  <div className="absolute right-0.5 top-0.5 w-4 h-4 rounded-full bg-primary" />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
