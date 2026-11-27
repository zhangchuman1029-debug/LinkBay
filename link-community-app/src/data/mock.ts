export type Community = {
  id: string
  name: string
  category: string
  city: string
  members: number
  description: string
  cover: string
  accent: string
  online: boolean
  joined?: boolean
}

export type Post = {
  id: number
  communityId: string
  author: string
  avatar: string
  role?: string
  time: string
  text: string
  image?: string
  likes: number
  comments: number
  liked?: boolean
  translation?: string
}

export type EventItem = {
  id: number
  communityId: string
  title: string
  date: string
  weekday: string
  time: string
  place: string
  city: string
  attendees: number
  capacity: number
  cover: string
  tag: string
  host: string
  price: string
  joined?: boolean
}

export const currentUser = {
  name: '林知夏',
  englishName: 'Zoe Lin',
  city: '深圳 · 南山',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=85',
  bio: '喜欢把有趣的人和想法，带到同一张桌上。',
  interests: ['独立创作', '城市漫步', 'AI 影像', '咖啡'],
}

export const communities: Community[] = [
  {
    id: 'lens-club',
    name: '湾区街头影像志',
    category: '摄影 · 城市文化',
    city: '深圳 · 香港',
    members: 128,
    description: '用镜头收集城市边角，也收集一起出门的人。',
    cover: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1200&q=88',
    accent: '#c4d8cf',
    online: true,
    joined: true,
  },
  {
    id: 'ai-film',
    name: 'AI 影像实验室',
    category: 'AI · 创意技术',
    city: '深圳 · 南山',
    members: 86,
    description: '把模型、镜头和灵感，变成可以一起玩的东西。',
    cover: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=1200&q=88',
    accent: '#d2d8ed',
    online: true,
    joined: true,
  },
  {
    id: 'slow-table',
    name: '慢桌计划',
    category: '生活 · 咖啡',
    city: '香港 · 中环',
    members: 54,
    description: '每周留一段时间，和新朋友好好坐下来。',
    cover: 'https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1200&q=88',
    accent: '#e8d8c2',
    online: true,
  },
  {
    id: 'hike-together',
    name: '山海之间',
    category: '户外 · 徒步',
    city: '深圳 · 香港',
    members: 210,
    description: '周末一起走远一点，认识沿途的人和风景。',
    cover: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=88',
    accent: '#c9d9d1',
    online: false,
  },
  {
    id: 'room-402',
    name: '402 寝室日常',
    category: '校园 · 生活',
    city: '深圳 · 大学城',
    members: 4,
    description: '一起生活的日子，值得留下来。',
    cover: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=88',
    accent: '#e5d9c8',
    online: true,
    joined: true,
  },
]

export const events: EventItem[] = [
  {
    id: 1,
    communityId: 'lens-club',
    title: '夜色入镜：南头古城漫游',
    date: '12.05',
    weekday: '周六',
    time: '16:30 — 20:00',
    place: '南头古城 · 南门',
    city: '深圳',
    attendees: 18,
    capacity: 24,
    cover: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=88',
    tag: '城市漫步',
    host: '湾区街头影像志',
    price: '免费',
  },
  {
    id: 2,
    communityId: 'ai-film',
    title: '用 AI 做一支 15 秒短片',
    date: '12.06',
    weekday: '周日',
    time: '14:00 — 17:30',
    place: '腾讯众创空间 · 2F',
    city: '深圳',
    attendees: 22,
    capacity: 30,
    cover: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=1000&q=88',
    tag: 'AI 工作坊',
    host: 'AI 影像实验室',
    price: '¥ 39',
  },
  {
    id: 3,
    communityId: 'slow-table',
    title: '不聊工作，聊聊最近喜欢的事',
    date: '12.12',
    weekday: '周六',
    time: '15:00 — 17:00',
    place: '中环 PMQ 元创方',
    city: '香港',
    attendees: 9,
    capacity: 12,
    cover: 'https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1000&q=88',
    tag: '围炉聊天',
    host: '慢桌计划',
    price: '自付饮品',
  },
]

export const initialPosts: Post[] = [
  {
    id: 101,
    communityId: 'lens-club',
    author: '许安',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=85',
    role: '组织者',
    time: '24 分钟前',
    text: '上周在深水埗绕了两个小时，最后最喜欢的反而是这条没什么人的小巷。周六南头见，带上你最近常用的那颗镜头。',
    image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1400&q=88',
    likes: 36,
    comments: 8,
    translation: 'Last week I spent two hours wandering through Sham Shui Po. My favorite spot turned out to be this quiet little lane. See you in Nantou this Saturday — bring the lens you use most lately.',
  },
  {
    id: 102,
    communityId: 'ai-film',
    author: '陈念',
    avatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=120&q=85',
    time: '2 小时前',
    text: '第一次把一段很普通的通勤路，做成了有点梦境感的画面。下周工作坊可以一起试试“熟悉的地方，陌生的视角”。',
    image: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=1400&q=88',
    likes: 24,
    comments: 5,
    translation: 'I turned an ordinary commute into something slightly dreamlike for the first time. Maybe we can try “familiar places, unfamiliar perspectives” at next week’s workshop.',
  },
  {
    id: 103,
    communityId: 'room-402',
    author: '林知夏',
    avatar: currentUser.avatar,
    time: '昨天',
    text: '我们把阳台收拾出来了。现在终于有地方一起晒太阳、喝咖啡，也顺便讨论下一次寝室大扫除。',
    likes: 12,
    comments: 3,
    translation: 'We finally tidied up the balcony. There’s now room to sit in the sun, have coffee, and talk about our next dorm clean-up.',
  },
]

export const communityMembers = [
  { name: '许安', role: '组织者', image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=85' },
  { name: '陈念', role: '管理员', image: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=120&q=85' },
  { name: '林知夏', role: '成员', image: currentUser.avatar },
  { name: 'Mia', role: '成员', image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=120&q=85' },
  { name: 'Leo', role: '成员', image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=120&q=85' },
]

export const imageSet = {
  skyline: 'https://images.unsplash.com/photo-1536599018102-9f803c140fc1?auto=format&fit=crop&w=1800&q=88',
  coffee: 'https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1200&q=88',
  city: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1200&q=88',
  workshop: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=1200&q=88',
}
