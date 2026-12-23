/* Authenticated photos are streamed from same-origin routes; the image optimizer cannot forward the session. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowLeft, Bell, Heart, LockKeyhole, MessageCircle, UserRound } from "lucide-react";
import type { workspaceAccess } from "@/lib/workspace/access";
import { avatarUrl, storyImageUrl, TOPICS, type CommunityProfileCard, type Notice, type Post, type Story, type Suggestion } from "@/lib/community/data";
import { BlockButton, DeleteStoryButton, FollowButton, MarkReadButton, ProfileForm, StoryForm, SuggestionActions } from "./SocialForms";

type Supabase = Awaited<ReturnType<typeof workspaceAccess>>["supabase"];
const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Harare" });

export function Avatar({ id, name, hasPhoto, large = false }: { id: string; name: string; hasPhoto: boolean; large?: boolean }) {
  const words = name.trim().split(/\s+/);
  const initials = ((words[0]?.[0] || "S") + (words.length > 1 ? words.at(-1)?.[0] || "" : "")).toUpperCase();
  return <span className={`community-avatar${large ? " large" : ""}`} aria-hidden="true">
    {hasPhoto ? <img src={avatarUrl(id)} alt="" loading="lazy" /> : initials}
  </span>;
}

export async function PeopleView({ supabase, userId, base }: { supabase: Supabase; userId: string; base: string }) {
  const [ownRes, storiesRes, suggestionsRes, noticesRes] = await Promise.all([
    supabase.from("community_profiles").select("bio,study_area,interests,photo_key").eq("user_id", userId).maybeSingle(),
    supabase.rpc("community_stories_feed"),
    supabase.rpc("community_suggestions", { p_limit: 10 }),
    supabase.from("community_notifications").select("kind,actor_name,post_id,created_at,read_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const own = ownRes.data as { bio: string; study_area: string | null; interests: string[]; photo_key: string | null } | null;
  const stories = (storiesRes.data || []) as Story[];
  const suggestions = (suggestionsRes.data || []) as Suggestion[];
  const notices = (noticesRes.data || []) as Notice[];
  const authors = [...new Set(stories.map((story) => story.author_id).filter((id) => id !== userId))];
  const authorRes = await Promise.all(authors.map((id) => supabase.rpc("community_profile", { p_student: id })));
  const authorById = new Map(authorRes.flatMap((res) => res.data ? [[(res.data as { id: string }).id, res.data as CommunityProfileCard]] : []));
  const unread = notices.filter((notice) => !notice.read_at).length;
  const failed = [ownRes, storiesRes, suggestionsRes, noticesRes].some((res) => res.error);
  if (failed) return <p className="community-error community-empty" role="alert">Profiles are unavailable. Ask a founder to check that the social database migration is installed, then refresh.</p>;
  return <>
    <section className="community-card community-people-card" aria-labelledby="my-profile">
      <h2 id="my-profile" className="community-visually-hidden">My profile</h2>
      <ProfileForm bio={own?.bio || ""} studyArea={own?.study_area || ""} interests={own?.interests || []} hasPhoto={Boolean(own?.photo_key)} photoUrl={avatarUrl(userId)} />
    </section>

    <section className="community-people-section" aria-labelledby="stories-heading">
      <div className="community-section-head"><div><h2 id="stories-heading">Stories</h2><p className="community-muted">Moments from students you follow, shown for 24 hours.</p></div></div>
      <details className="community-details"><summary>Share a story</summary><StoryForm /></details>
      {stories.length ? <div className="community-story-strip">
        {stories.map((story) => {
          const author = story.author_id === userId ? null : authorById.get(story.author_id);
          const name = story.author_id === userId ? "You" : author?.name || "Student";
          return <article key={story.id} className="community-card community-story">
            <div className="community-byline"><Avatar id={story.author_id} name={name} hasPhoto={story.author_id === userId ? Boolean(own?.photo_key) : Boolean(author?.has_photo)} />
              <div><strong>{name}</strong><time dateTime={story.created_at}>{when.format(new Date(story.created_at))}</time></div>
            </div>
            {story.body && <p className="community-post-body">{story.body}</p>}
            {story.image_key && (story.image_type?.startsWith("video/")
              ? <video className="community-story-image community-video" controls preload="metadata" playsInline src={storyImageUrl(story.id)} aria-label={`Video story from ${name}`} />
              : <img className="community-story-image" loading="lazy" src={storyImageUrl(story.id)} alt={`Story from ${name}`} />)}
            {story.author_id === userId && <DeleteStoryButton id={story.id} />}
          </article>;
        })}
      </div> : <div className="community-empty community-compact"><Heart size={22} /><p>Follow students to see their stories here.</p></div>}
    </section>

    <section className="community-people-section" aria-labelledby="suggested-heading">
      <div className="community-section-head"><div><h2 id="suggested-heading">Suggested for you</h2><p className="community-muted">Founders, students who share your study area, your groups, and recently active peers.</p></div></div>
      {suggestions.length ? <div className="community-people-grid">
        {suggestions.map((person) => <article key={person.user_id} className="community-card community-person">
          <Avatar id={person.user_id} name={person.name} hasPhoto={person.has_photo} large />
          <div><Link href={`${base}?student=${person.user_id}`}><strong>{person.name}</strong></Link>
            {person.is_founder && <span className="community-chip">Team</span>}
            <p className="community-muted">{person.reason}{person.study_area && !person.is_founder ? ` · ${person.study_area}` : ""}</p>
          </div>
          <SuggestionActions id={person.user_id} following={false} />
        </article>)}
      </div> : <div className="community-empty community-compact"><UserRound size={22} /><p>New suggestions appear as students share their study areas and join groups.</p></div>}
    </section>

    <section className="community-people-section" aria-labelledby="activity-heading">
      <div className="community-section-head"><div><h2 id="activity-heading">Activity</h2><p className="community-muted">Only you can see your activity. {unread ? `${unread} new` : "You are up to date"}.</p></div>
        {unread > 0 && <MarkReadButton />}
      </div>
      {notices.length ? <ul className="community-activity">
        {notices.map((notice, index) => <li key={`${notice.created_at}-${index}`} className={notice.read_at ? "" : "unread"}>
          <Bell size={15} aria-hidden="true" />
          <span>{notice.kind === "followed" ? <><strong>{notice.actor_name}</strong> followed you</> : <><strong>{notice.actor_name}</strong> liked your post</>}</span>
          {notice.post_id && <Link href={`${base}?thread=${notice.post_id}`}>View</Link>}
          <time dateTime={notice.created_at}>{when.format(new Date(notice.created_at))}</time>
        </li>)}
      </ul> : <div className="community-empty community-compact"><Bell size={22} /><p>When students follow you or like your posts, you’ll see it here.</p></div>}
    </section>
  </>;
}

export async function ProfileView({ supabase, userId, studentId, base }: { supabase: Supabase; userId: string; studentId: string; base: string }) {
  const [profileRes, postsRes, blockRes] = await Promise.all([
    supabase.rpc("community_profile", { p_student: studentId }),
    supabase.from("community_posts").select("id,author_id,author_name,author_is_founder,scope,group_id,parent_id,title,body,attachment_name,attachment_type,created_at,hidden")
      .eq("author_id", studentId).is("parent_id", null).neq("scope", "feedback").order("created_at", { ascending: false }).limit(20),
    supabase.from("community_blocks").select("blocked_id").eq("blocker_id", userId).eq("blocked_id", studentId).maybeSingle(),
  ]);
  const blocked = Boolean(blockRes.data);
  if (profileRes.error || !profileRes.data) {
    return <section className="community-empty">
      <LockKeyhole size={25} />
      <h3>{blocked ? "You have blocked this student" : "This profile is unavailable"}</h3>
      <p>{blocked ? "Unblock this student to view their profile again." : "Profiles are shared with registered students who are active in the community."}</p>
      {blocked && <BlockButton id={studentId} blocked />}
      <Link className="community-back" href={`${base}?view=people`}><ArrowLeft size={14} /> Back to profiles</Link>
    </section>;
  }
  const profile = profileRes.data as CommunityProfileCard;
  const posts = (postsRes.data || []) as Post[];
  return <>
    <Link className="community-back" href={`${base}?view=people`}><ArrowLeft size={16} /> Back to profiles</Link>
    <section className="community-card community-profile-hero">
      <Avatar id={profile.id} name={profile.name} hasPhoto={profile.has_photo} large />
      <div className="community-profile-info">
        <div className="community-kicker">{profile.is_founder ? "ACADEMIC SUPPORT TEAM" : "STUDENT PROFILE"}</div>
        <h2>{profile.name}</h2>
        {profile.study_area && <p className="community-muted">{profile.study_area}</p>}
        {profile.bio && <p>{profile.bio}</p>}
        {profile.interests.length > 0 && <ul className="community-tags" aria-label="Interests">{profile.interests.map((tag) => <li key={tag}>{tag}</li>)}</ul>}
        {profile.is_self ? <Link className="exec-button ghost" href={`${base}?view=people#my-profile`}>Edit my profile</Link> : (
          <div className="community-profile-actions">
            {!profile.is_founder && <FollowButton id={profile.id} following={profile.following} />}
            {!profile.is_founder && <BlockButton id={profile.id} blocked={profile.blocked} />}
          </div>
        )}
      </div>
    </section>
    <section className="community-people-section" aria-labelledby="posts-heading">
      <div className="community-section-head"><div><h2 id="posts-heading">Recent discussions</h2><p className="community-muted">Public-to-students posts from this student. Private feedback is never shown here.</p></div></div>
      {posts.length ? <div className="community-group-grid">
        {posts.map((post) => <Link key={post.id} href={`${base}?thread=${post.id}`} className="community-card community-post-link">
          <span className="community-chip">{TOPICS[post.scope]}</span>
          <h3>{post.title}</h3>
          <p className="community-excerpt">{post.body}</p>
          <span className="community-muted"><MessageCircle size={13} aria-hidden="true" /> {when.format(new Date(post.created_at))}</span>
        </Link>)}
      </div> : <div className="community-empty community-compact"><MessageCircle size={22} /><p>No discussions yet.</p></div>}
    </section>
  </>;
}
