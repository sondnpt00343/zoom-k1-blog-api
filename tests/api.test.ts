import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'

const app = createApp()

function auth(token: string) {
  return { Authorization: `Bearer ${token}` }
}

async function registerUser(
  suffix: string,
  username = `user_${suffix}`,
  email?: string,
) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({
      email: email ?? `${username}@test.local`,
      password: 'password12',
      displayName: 'Test User',
      username,
    })
  expect(res.status).toBe(201)
  return {
    token: res.body.token as string,
    userId: res.body.user.id as string,
    username,
  }
}

async function promoteToAdmin(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { role: 'admin' },
  })
}

async function registerAdminUser(
  suffix: string,
  username = `admin_${suffix}`,
  email?: string,
) {
  const u = await registerUser(suffix, username, email)
  await promoteToAdmin(u.userId)
  return u
}

describe('health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })
})

describe('auth', () => {
  it('registers and logs in', async () => {
    const { token, userId } = await registerUser('a')
    const me = await request(app).get('/api/v1/auth/me').set(auth(token))
    expect(me.status).toBe(200)
    expect(me.body.user.id).toBe(userId)

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'user_a@test.local',
      password: 'password12',
    })
    expect(login.status).toBe(200)
    expect(login.body.token).toBeTruthy()
  })

  it('rejects duplicate email', async () => {
    await registerUser('dup1', 'udup1')
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'udup1@test.local',
        password: 'password12',
        displayName: 'X',
        username: 'other_name',
      })
    expect(res.status).toBe(409)
  })

  it('rejects duplicate username', async () => {
    await registerUser('ux1', 'sameuname')
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'other@test.local',
        password: 'password12',
        displayName: 'X',
        username: 'sameuname',
      })
    expect(res.status).toBe(409)
  })

  it('rejects bad login', async () => {
    await registerUser('badlogin', 'badlogin')
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'badlogin@test.local',
      password: 'wrongpassword',
    })
    expect(res.status).toBe(401)
  })

  it('requires token for /auth/me', async () => {
    const res = await request(app).get('/api/v1/auth/me')
    expect(res.status).toBe(401)
  })

  it('rejects suspended user login', async () => {
    const { userId } = await registerUser('sus', 'suspended_u')
    await prisma.user.update({
      where: { id: userId },
      data: { status: 'suspended' },
    })
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'suspended_u@test.local',
      password: 'password12',
    })
    expect(res.status).toBe(403)
  })
})

describe('profile & posts', () => {
  it('patches profile and manages posts', async () => {
    const { token, userId } = await registerUser('p1', 'writer_one')
    const patch = await request(app)
      .patch('/api/v1/me/profile')
      .set(auth(token))
      .send({ bio: 'Hello', avatarUrl: '' })
    expect(patch.status).toBe(200)
    expect(patch.body.bio).toBe('Hello')

    const patchRelative = await request(app)
      .patch('/api/v1/me/profile')
      .set(auth(token))
      .send({ avatarUrl: '/uploads/face-abc.png' })
    expect(patchRelative.status).toBe(200)
    expect(patchRelative.body.avatarUrl).toBe('/uploads/face-abc.png')

    const prof = await request(app).get('/api/v1/profiles/writer_one')
    expect(prof.status).toBe(200)
    expect(prof.body.username).toBe('writer_one')

    const miss = await request(app).get('/api/v1/profiles/nobody_xyz')
    expect(miss.status).toBe(404)

    const create = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({
        title: 'Hello World',
        body: 'Some content here for reading time.',
      })
    expect(create.status).toBe(201)
    const postId = create.body.id as string
    expect(create.body.status).toBe('draft')

    const mine = await request(app).get('/api/v1/me/posts').set(auth(token))
    expect(mine.status).toBe(200)
    expect(mine.body.length).toBe(1)

    const pub = await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})
    expect(pub.status).toBe(200)
    expect(pub.body.status).toBe('published')
    expect(pub.body.publishedAt).toBeTruthy()

    const list = await request(app).get('/api/v1/posts/published')
    expect(list.status).toBe(200)
    expect(list.body.length).toBe(1)

    const bySlug = await request(app).get(
      '/api/v1/posts/by-slug/writer_one/hello-world',
    )
    expect(bySlug.status).toBe(200)
    expect(bySlug.body.title).toBe('Hello World')

    const search = await request(app).get('/api/v1/posts/search').query({ q: 'Hello' })
    expect(search.status).toBe(200)
    expect(search.body.length).toBe(1)

    const emptySearch = await request(app).get('/api/v1/posts/search').query({ q: '   ' })
    expect(emptySearch.status).toBe(200)
    expect(emptySearch.body).toEqual([])

    const { token: t2 } = await registerUser('p2', 'other_writer')
    const forbidden = await request(app)
      .patch(`/api/v1/posts/${postId}`)
      .set(auth(t2))
      .send({ title: 'Hacked' })
    expect(forbidden.status).toBe(403)

    const unpub = await request(app)
      .post(`/api/v1/posts/${postId}/unpublish`)
      .set(auth(token))
    expect(unpub.status).toBe(200)
    expect(unpub.body.status).toBe('draft')

    await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})

    const del = await request(app)
      .delete(`/api/v1/posts/${postId}`)
      .set(auth(token))
    expect(del.status).toBe(204)

    const listAfter = await request(app).get('/api/v1/posts/published')
    expect(listAfter.body.length).toBe(0)

    const bySlugGone = await request(app).get(
      '/api/v1/posts/by-slug/writer_one/hello-world',
    )
    expect(bySlugGone.status).toBe(404)
  })

  it('slug collision appends suffix', async () => {
    const { token } = await registerUser('slug', 'slug_user')
    const a = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'Same', slug: 'fixed-slug', body: 'a' })
    expect(a.status).toBe(201)
    const b = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'Same', slug: 'fixed-slug', body: 'b' })
    expect(b.status).toBe(201)
    expect(b.body.slug).not.toBe(a.body.slug)
  })

  it('by-slug returns draft only for author with token', async () => {
    const { token, username } = await registerUser('draftslug', 'draft_slug_writer')
    const create = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'Draft only', body: 'x', slug: 'my-draft-slug' })
    expect(create.status).toBe(201)
    expect(create.body.status).toBe('draft')

    const anon = await request(app).get(
      `/api/v1/posts/by-slug/${encodeURIComponent(username)}/my-draft-slug`,
    )
    expect(anon.status).toBe(404)

    const owner = await request(app)
      .get(`/api/v1/posts/by-slug/${encodeURIComponent(username)}/my-draft-slug`)
      .set(auth(token))
    expect(owner.status).toBe(200)
    expect(owner.body.title).toBe('Draft only')
    expect(owner.body.status).toBe('draft')

    const { token: otherToken } = await registerUser('draftslug2', 'draft_slug_other')
    const forbidden = await request(app)
      .get(`/api/v1/posts/by-slug/${encodeURIComponent(username)}/my-draft-slug`)
      .set(auth(otherToken))
    expect(forbidden.status).toBe(404)
  })

  it('filters published posts by authorUsername', async () => {
    const { token, username } = await registerUser('authf', 'author_filter')
    const create = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'Only mine', body: 'content here.' })
    expect(create.status).toBe(201)
    const postId = create.body.id as string
    const published = await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})
    expect(published.status).toBe(200)
    const withAuthor = await request(app).get('/api/v1/posts/published').query({
      authorUsername: username,
      include: 'author',
    })
    expect(withAuthor.status).toBe(200)
    expect(withAuthor.body.posts.length).toBe(1)
    expect(withAuthor.body.posts[0].title).toBe('Only mine')
    const other = await request(app).get('/api/v1/posts/published').query({
      authorUsername: 'nobody_matches_12345',
      include: 'author',
    })
    expect(other.status).toBe(200)
    expect(other.body.posts.length).toBe(0)
  })
})

describe('tags & topics', () => {
  it('CRUD list and follow topic', async () => {
    const { token: adminTok } = await registerAdminUser('tg_adm', 'tagger_admin')
    const { token } = await registerUser('tg', 'tagger')

    const list0 = await request(app).get('/api/v1/tags')
    expect(list0.status).toBe(200)
    expect(list0.body).toEqual([])

    const needAuth = await request(app).post('/api/v1/tags').send({ name: 'x' })
    expect(needAuth.status).toBe(401)

    const forbiddenWriter = await request(app)
      .post('/api/v1/tags')
      .set(auth(token))
      .send({ name: 'No' })
    expect(forbiddenWriter.status).toBe(403)

    const t1 = await request(app)
      .post('/api/v1/tags')
      .set(auth(adminTok))
      .send({ name: 'TypeScript' })
    expect(t1.status).toBe(201)
    const tagId = t1.body.id as string

    const list1 = await request(app).get('/api/v1/tags')
    expect(list1.body.length).toBe(1)

    const one = await request(app).get(`/api/v1/tags/${tagId}`)
    expect(one.status).toBe(200)

    const top = await request(app)
      .post('/api/v1/topics')
      .set(auth(adminTok))
      .send({ name: 'Web Dev', description: 'All web' })
    expect(top.status).toBe(201)
    const topicId = top.body.id as string

    const topics = await request(app).get('/api/v1/topics')
    expect(topics.body.length).toBe(1)

    const fol = await request(app)
      .post(`/api/v1/topics/${topicId}/follow`)
      .set(auth(token))
    expect(fol.status).toBe(204)

    const fol2 = await request(app)
      .post(`/api/v1/topics/${topicId}/follow`)
      .set(auth(token))
    expect(fol2.status).toBe(204)

    await request(app)
      .delete(`/api/v1/topics/${topicId}/follow`)
      .set(auth(token))
      .expect(204)

    const badTopic = await request(app)
      .post(`/api/v1/topics/${crypto.randomUUID()}/follow`)
      .set(auth(token))
    expect(badTopic.status).toBe(404)
  })
})

describe('admin /admin/tags and /admin/topics', () => {
  it('creates tag and topic via canonical admin paths', async () => {
    const { token: adminTok } = await registerAdminUser('adm_ns', 'admin_ns_user')
    const tag = await request(app)
      .post('/api/v1/admin/tags')
      .set(auth(adminTok))
      .send({ name: 'AdminNamespaceTag' })
    expect(tag.status).toBe(201)
    expect(tag.body.name).toBe('AdminNamespaceTag')

    const topic = await request(app)
      .post('/api/v1/admin/topics')
      .set(auth(adminTok))
      .send({ name: 'AdminNamespaceTopic', description: 'ns' })
    expect(topic.status).toBe(201)
    expect(topic.body.name).toBe('AdminNamespaceTopic')
  })

  it('returns 401 without token on admin tag create', async () => {
    const res = await request(app)
      .post('/api/v1/admin/tags')
      .send({ name: 'x' })
    expect(res.status).toBe(401)
  })
})

describe('post tags', () => {
  it('replaces tags on post', async () => {
    const { token: adminTok } = await registerAdminUser('pt_adm', 'pt_admin')
    const { token } = await registerUser('pt', 'pt_user')
    const tagA = await request(app)
      .post('/api/v1/tags')
      .set(auth(adminTok))
      .send({ name: 'A' })
    const tagB = await request(app)
      .post('/api/v1/tags')
      .set(auth(adminTok))
      .send({ name: 'B' })
    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'Tagged', body: 'x' })
    const postId = post.body.id as string

    const badTag = await request(app)
      .put(`/api/v1/posts/${postId}/tags`)
      .set(auth(token))
      .send({ tagIds: [tagA.body.id, crypto.randomUUID()] })
    expect(badTag.status).toBe(400)

    const ok = await request(app)
      .put(`/api/v1/posts/${postId}/tags`)
      .set(auth(token))
      .send({ tagIds: [tagA.body.id, tagB.body.id] })
    expect(ok.status).toBe(204)
  })
})

describe('comments', () => {
  it('threads and soft delete', async () => {
    const { token } = await registerUser('cm', 'commenter')
    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'C', body: 'body' })
    const postId = post.body.id as string
    await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})

    const c1 = await request(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set(auth(token))
      .send({ body: 'root' })
    expect(c1.status).toBe(201)
    const c1id = c1.body.id as string

    const c2 = await request(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set(auth(token))
      .send({ body: 'reply', parentId: c1id })
    expect(c2.status).toBe(201)
    const c2id = c2.body.id as string

    const list = await request(app).get(`/api/v1/posts/${postId}/comments`)
    expect(list.body.length).toBe(2)

    const { token: other } = await registerUser('cm2', 'commenter2')
    const badParent = await request(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set(auth(other))
      .send({ body: 'bad', parentId: crypto.randomUUID() })
    expect(badParent.status).toBe(400)

    const draftOnly = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'D', body: 'd' })
    const draftId = draftOnly.body.id as string
    const onDraft = await request(app)
      .post(`/api/v1/posts/${draftId}/comments`)
      .set(auth(token))
      .send({ body: 'nope' })
    expect(onDraft.status).toBe(403)

    const patchOther = await request(app)
      .patch(`/api/v1/comments/${c1id}`)
      .set(auth(other))
      .send({ body: 'hack' })
    expect(patchOther.status).toBe(403)

    const patchOk = await request(app)
      .patch(`/api/v1/comments/${c1id}`)
      .set(auth(token))
      .send({ body: 'edited' })
    expect(patchOk.status).toBe(200)
    expect(patchOk.body.body).toBe('edited')

    const p = await prisma.post.findUnique({ where: { id: postId } })
    const before = p!.commentCount

    await request(app).delete(`/api/v1/comments/${c2id}`).set(auth(token)).expect(204)
    await request(app).delete(`/api/v1/comments/${c1id}`).set(auth(token)).expect(204)

    const p2 = await prisma.post.findUnique({ where: { id: postId } })
    expect(p2!.commentCount).toBe(before - 2)
  })
})

describe('claps', () => {
  it('validates count and aggregates', async () => {
    const { token } = await registerUser('cl', 'clap_user')
    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'Clap me', body: 'x' })
    const postId = post.body.id as string
    await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})

    const bad0 = await request(app)
      .put(`/api/v1/posts/${postId}/claps`)
      .set(auth(token))
      .send({ count: 0 })
    expect(bad0.status).toBe(400)

    const bad51 = await request(app)
      .put(`/api/v1/posts/${postId}/claps`)
      .set(auth(token))
      .send({ count: 51 })
    expect(bad51.status).toBe(400)

    const ok = await request(app)
      .put(`/api/v1/posts/${postId}/claps`)
      .set(auth(token))
      .send({ count: 10 })
    expect(ok.status).toBe(200)
    expect(ok.body.count).toBe(10)

    const me = await request(app)
      .get(`/api/v1/posts/${postId}/claps/me`)
      .set(auth(token))
    expect(me.body.count).toBe(10)

    const { token: t2 } = await registerUser('cl2', 'clap_user2')
    await request(app)
      .put(`/api/v1/posts/${postId}/claps`)
      .set(auth(t2))
      .send({ count: 5 })

    const pub = await request(app).get('/api/v1/posts/published')
    expect(pub.body[0].clapCount).toBe(15)
  })
})

describe('follows & bookmarks', () => {
  it('user follow and bookmarks', async () => {
    const a = await registerUser('fa', 'user_a_f')
    const b = await registerUser('fb', 'user_b_f')

    const self = await request(app)
      .post(`/api/v1/users/${a.userId}/follow`)
      .set(auth(a.token))
    expect(self.status).toBe(400)

    const ok = await request(app)
      .post(`/api/v1/users/${b.userId}/follow`)
      .set(auth(a.token))
    expect(ok.status).toBe(204)

    await request(app)
      .post(`/api/v1/users/${b.userId}/follow`)
      .set(auth(a.token))
      .expect(204)

    await request(app)
      .delete(`/api/v1/users/${b.userId}/follow`)
      .set(auth(a.token))
      .expect(204)

    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(b.token))
      .send({ title: 'Bm', body: 'x' })
    const postId = post.body.id as string

    await request(app)
      .post(`/api/v1/posts/${postId}/bookmark`)
      .set(auth(a.token))
      .expect(204)
    await request(app)
      .post(`/api/v1/posts/${postId}/bookmark`)
      .set(auth(a.token))
      .expect(204)

    const bm = await request(app).get('/api/v1/me/bookmarks').set(auth(a.token))
    expect(bm.status).toBe(200)
    expect(bm.body.length).toBe(1)

    await request(app)
      .delete(`/api/v1/posts/${postId}/bookmark`)
      .set(auth(a.token))
      .expect(204)
  })
})

describe('read events & media & revisions', () => {
  it('records read, media, revisions', async () => {
    const { token } = await registerUser('re', 'rev_user')
    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'R', body: 'long '.repeat(50) })
    const postId = post.body.id as string
    await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})

    const ev = await request(app)
      .post(`/api/v1/posts/${postId}/read-events`)
      .send({ sessionId: 'sess-1', readRatio: 0.75 })
    expect(ev.status).toBe(201)
    expect(ev.body.readRatio).toBeCloseTo(0.75)

    const evAuth = await request(app)
      .post(`/api/v1/posts/${postId}/read-events`)
      .set(auth(token))
      .send({ sessionId: 'sess-2' })
    expect(evAuth.status).toBe(201)
    expect(evAuth.body.userId).toBeTruthy()

    const p = await prisma.post.findUnique({ where: { id: postId } })
    expect(p!.viewCount).toBeGreaterThanOrEqual(2)

    const media = await request(app)
      .post('/api/v1/media')
      .set(auth(token))
      .send({
        storageKey: 'k1',
        url: 'https://example.com/x.png',
        mimeType: 'image/png',
        byteSize: '1024',
      })
    expect(media.status).toBe(201)

    const { token: other } = await registerUser('re2', 'rev_user2')
    const forbidden = await request(app)
      .get(`/api/v1/media/${media.body.id}`)
      .set(auth(other))
    expect(forbidden.status).toBe(403)

    const revs0 = await request(app)
      .get(`/api/v1/posts/${postId}/revisions`)
      .set(auth(other))
    expect(revs0.status).toBe(403)

    const rev = await request(app)
      .post(`/api/v1/posts/${postId}/revisions`)
      .set(auth(token))
      .send({
        snapshot: { title: 'R', body: 'snap', subtitle: null },
      })
    expect(rev.status).toBe(201)

    const list = await request(app)
      .get(`/api/v1/posts/${postId}/revisions`)
      .set(auth(token))
    expect(list.body.length).toBe(1)
  })
})

describe('404 routes', () => {
  it('unknown path', async () => {
    const res = await request(app).get('/api/v1/nope')
    expect(res.status).toBe(404)
  })
})

describe('validation & edge cases', () => {
  it('rejects invalid register body', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'not-an-email',
        password: 'short',
        displayName: '',
        username: 'a',
      })
    expect(res.status).toBe(400)
  })

  it('rejects bad bearer token', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set({ Authorization: 'Bearer not.a.jwt' })
    expect(res.status).toBe(401)
  })

  it('returns 404 for comments on missing post', async () => {
    const res = await request(app).get(
      `/api/v1/posts/${crypto.randomUUID()}/comments`,
    )
    expect(res.status).toBe(404)
  })

  it('returns 409 when updating post to taken slug', async () => {
    const { token } = await registerUser('sl', 'slug_conflict')
    const a = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'A', slug: 'unique-a', body: 'a' })
    const b = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'B', slug: 'unique-b', body: 'b' })
    const patch = await request(app)
      .patch(`/api/v1/posts/${a.body.id}`)
      .set(auth(token))
      .send({ slug: 'unique-b' })
    expect(patch.status).toBe(409)
  })

  it('read-events rejects missing published post', async () => {
    const res = await request(app)
      .post(`/api/v1/posts/${crypto.randomUUID()}/read-events`)
      .send({ sessionId: 's' })
    expect(res.status).toBe(404)
  })
})

describe('post topics, profile stats, include author', () => {
  it('puts topics on post and lists by topic slug', async () => {
    const { token: adminTok } = await registerAdminUser('pt2_adm', 'topicer_admin')
    const { token } = await registerUser('pt2', 'topicer')
    const tp = await request(app)
      .post('/api/v1/topics')
      .set(auth(adminTok))
      .send({
        name: 'Dev',
        slug: 'dev-topic',
        description: 'd',
      })
    expect(tp.status).toBe(201)
    const topicId = tp.body.id as string
    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'T', body: 'b' })
    const postId = post.body.id as string
    await request(app)
      .post(`/api/v1/posts/${postId}/publish`)
      .set(auth(token))
      .send({})
    const put = await request(app)
      .put(`/api/v1/posts/${postId}/topics`)
      .set(auth(token))
      .send({ topicIds: [topicId] })
    expect(put.status).toBe(204)
    const byTopic = await request(app).get('/api/v1/topics/by-slug/dev-topic/posts')
    expect(byTopic.status).toBe(200)
    expect(Array.isArray(byTopic.body)).toBe(true)
    expect(byTopic.body.length).toBe(1)
  })

  it('includes followerCount on profile', async () => {
    const a = await registerUser('fc1', 'fc_a')
    const b = await registerUser('fc2', 'fc_b')
    await request(app).post(`/api/v1/users/${b.userId}/follow`).set(auth(a.token))
    const prof = await request(app).get('/api/v1/profiles/fc_b')
    expect(prof.status).toBe(200)
    expect(prof.body.followerCount).toBe(1)
  })

  it('includes author profiles on published feed', async () => {
    const { token, userId } = await registerUser('ia1', 'ia_auth')
    const post = await request(app)
      .post('/api/v1/posts')
      .set(auth(token))
      .send({ title: 'IA', body: 'x' })
    await request(app)
      .post(`/api/v1/posts/${post.body.id}/publish`)
      .set(auth(token))
      .send({})
    const feed = await request(app)
      .get('/api/v1/posts/published')
      .query({ include: 'author' })
    expect(feed.status).toBe(200)
    expect(feed.body.posts.length).toBe(1)
    expect(feed.body.profilesByUserId[userId]).toBeTruthy()
  })
})
