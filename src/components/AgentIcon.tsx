import React from 'react';
import {
  BarChart3,
  Bot,
  CalendarClock,
  FileText,
  Film,
  Hash,
  Image,
  MessageSquareReply,
  PenLine,
  Sparkles,
  Tag,
  Target,
  Type,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Target,
  PenLine,
  Type,
  Image,
  Film,
  CalendarClock,
  BarChart3,
  Hash,
  Sparkles,
  MessageSquareReply,
  Tag,
  FileText,
};

export function AgentIcon({ name, className = 'w-4 h-4' }: { name: string; className?: string }) {
  const Icon = ICON_MAP[name] ?? Bot;
  return <Icon className={className} />;
}
