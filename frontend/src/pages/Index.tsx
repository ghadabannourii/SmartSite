import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Building2, ArrowRight, ChevronRight, Shield, Brain, Eye, BarChart3, Zap, Globe, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ConstructionScene from '@/components/3d/ConstructionScene';

const features = [
  { icon: Brain, title: 'AI-Powered Predictions', desc: 'Predict delays, cost overruns, and safety risks before they happen with 94% accuracy.' },
  { icon: Eye, title: 'Computer Vision', desc: 'Real-time site monitoring with automated safety compliance and progress tracking.' },
  { icon: BarChart3, title: 'Smart Analytics', desc: 'Deep insights across all your construction sites with unified dashboards.' },
  { icon: Shield, title: 'Safety First', desc: 'Automated incident detection and QHSE compliance monitoring 24/7.' },
  { icon: Zap, title: 'Real-time Alerts', desc: 'Instant notifications for critical events, anomalies, and milestones.' },
  { icon: Globe, title: 'Multi-site Management', desc: 'Manage hundreds of sites worldwide from a single command center.' },
];

const stats = [
  { value: '500+', label: 'Construction Sites' },
  { value: '94%', label: 'Prediction Accuracy' },
  { value: '$2.1B', label: 'Budget Managed' },
  { value: '47%', label: 'Fewer Incidents' },
];

const trustedLogos = ['AECOM', 'Bechtel', 'Skanska', 'Turner', 'Bouygues', 'Vinci'];

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Navbar */}
      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/60 backdrop-blur-xl"
      >
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
              <img src="/smartsite.png" alt="SmartSite AI" className="w-7 h-7 object-contain" />
            </div>
            <span className="font-bold text-lg gradient-text">SMARTSITE</span>
          </Link>
          <div className="hidden md:flex items-center gap-8">
            {['Product', 'Features', 'Pricing', 'Security'].map(item => (
              <button key={item} className="text-sm text-muted-foreground hover:text-foreground transition-colors">{item}</button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate('/login')} className="text-muted-foreground">
              Sign in
            </Button>
            <Button size="sm" onClick={() => navigate('/login')} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              Get Started <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </div>
      </motion.nav>

      {/* Hero */}
      <section className="relative pt-32 pb-20 min-h-[90vh] flex items-center">
        {/* 3D Background */}
        <div className="absolute inset-0 opacity-40">
          <ConstructionScene className="w-full h-full" />
        </div>
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/40" />
        {/* Glow */}
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full bg-primary/5 blur-[120px]" />

        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="max-w-3xl"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-6">
              <Zap className="w-3 h-3" />
              AI-Powered Construction Intelligence
            </div>
            <h1 className="text-5xl md:text-7xl font-extrabold leading-[1.05] mb-6">
              Build Smarter.{' '}
              <span className="gradient-text">Build Safer.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-xl mb-8 leading-relaxed">
              The enterprise AI platform that transforms construction site management with predictive analytics, computer vision, and real-time monitoring.
            </p>
            <div className="flex flex-wrap gap-4">
              <Button size="lg" onClick={() => navigate('/login')} className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 h-12 text-base">
                Start Free Trial <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
              <Button size="lg" variant="outline" className="border-border hover:bg-muted/50 px-8 h-12 text-base">
                Book Demo
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats */}
      <section className="relative py-16 border-y border-border/50">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="text-center"
              >
                <div className="text-3xl md:text-4xl font-extrabold gradient-text mb-1">{stat.value}</div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-6">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Intelligent Construction Management</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">Everything you need to manage, monitor, and optimize construction projects at scale.</p>
          </motion.div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="glass-card-hover p-6 group cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <feature.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{feature.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust section */}
      <section className="py-16 border-t border-border/50">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-sm text-muted-foreground mb-8">Trusted by the world's leading construction companies</p>
          <div className="flex flex-wrap justify-center gap-10">
            {trustedLogos.map(name => (
              <div key={name} className="text-lg font-bold text-muted-foreground/40">{name}</div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="glass-card p-12 md:p-16 text-center relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-accent/5" />
            <div className="relative z-10">
              <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to transform your construction sites?</h2>
              <p className="text-muted-foreground max-w-xl mx-auto mb-8">Join 500+ construction companies using SmartSite to build smarter, safer, and more efficiently.</p>
              <div className="flex flex-wrap justify-center gap-4">
                <Button size="lg" onClick={() => navigate('/login')} className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 h-12">
                  Start Free Trial <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
                <Button size="lg" variant="outline" className="border-border hover:bg-muted/50 px-8 h-12">
                  Talk to Sales
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 py-12">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
                <img src="/smartsite.png" alt="SmartSite AI" className="w-6 h-6 object-contain" />
              </div>
              <span className="font-bold gradient-text">SMARTSITE AI</span>
            </div>
            <p className="text-sm text-muted-foreground">© 2026 SmartSite AI. Tous droits réservés.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
