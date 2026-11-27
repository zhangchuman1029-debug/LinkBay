import type { ExternalCommunityContent } from '../services/externalCommunities.js'

export const externalDemoContent: ExternalCommunityContent[] = [
  {
    id: 'demo-discord-message-1',
    externalCommunityId: 'demo-discord-design',
    platform: 'discord',
    communityName: '湾区体验设计交流',
    contentType: 'message',
    content: '周末想约一次作品集互评，重点聊移动端信息层级和无障碍细节。',
    originalTimestamp: '2026-11-28T10:30:00+08:00',
    accessLevel: 'demo',
    isDemo: true,
  },
  {
    id: 'demo-telegram-announcement-1',
    externalCommunityId: 'demo-telegram-photo',
    platform: 'telegram',
    communityName: '城市影像散步小组',
    contentType: 'announcement',
    content: '下周六下午安排城市街拍散步，集合地点和路线将在活动前由组织者确认。',
    originalTimestamp: '2026-11-27T18:00:00+08:00',
    accessLevel: 'demo',
    isDemo: true,
  },
  {
    id: 'demo-whatsapp-event-1',
    externalCommunityId: 'demo-whatsapp-coffee',
    platform: 'whatsapp',
    communityName: '南山咖啡爱好者',
    contentType: 'event',
    content: '咖啡风味分享会演示活动。时间与地点仅用于界面展示。',
    originalTimestamp: '2026-12-05T14:00:00+08:00',
    accessLevel: 'demo',
    isDemo: true,
  },
]
