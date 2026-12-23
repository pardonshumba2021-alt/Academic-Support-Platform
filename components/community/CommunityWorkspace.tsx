import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass, FileText, HeartHandshake, LockKeyhole, MessageCircle, MessagesSquare, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { workspaceAccess } from "@/lib/workspace/access";
import { COMMUNITY_ID, TOPICS, type Group, type Post } from "@/lib/community/data";
import { Composer, Control, GroupForm } from "./CommunityForms";
import { ReactionButtons } from "./SocialForms";
import { Avatar, PeopleView, ProfileView } from "./PeopleWorkspace";
import "./community.css";

const VIEWS = [
  ["all", "All discussions", MessagesSquare], ["following", "Following", HeartHandshake], ["people", "Profiles & stories", UserRound],
  ["general", "General", Compass], ["experiences", "Experiences", HeartHandshake],
  ["questions", "Questions & feedback", MessageCircle], ["groups", "Peer support groups", UsersRound],
  ["feedback", "Private feedback", LockKeyhole],
] as const;
const SIZE = 20;
const columns = "id,author_id,author_name,author_is_founder,scope,group_id,parent_id,title,body,attachment_name,attachment_type,created_at,hidden";
const date = new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Africa/Harare"});
const uuid = (value: string) => COMMUNITY_ID.test(value) ? value : null;
const esc = (value: string | string[] | undefined) => typeof value === "string" ? value : "";
export type CommunityQuery = Promise<Record<string,string | string[] | undefined>>;

export default async function CommunityWorkspace({ staff = false, searchParams }: { staff?: boolean; searchParams: CommunityQuery }) {
  const [{ supabase, user }, sp] = await Promise.all([workspaceAccess(staff ? ["owner"] : ["student"]), searchParams]);
  const base = staff ? "/admin/community" : "/dashboard/messages";
  const uri = (params: Record<string,string | number | null | undefined> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key,value]) => { if (value != null && value !== "") query.set(key,String(value)); });
    return `${base}${query.size ? `?${query.toString()}` : ""}`;
  };
  const requested = esc(sp.view), threadId = uuid(esc(sp.thread)), groupId = uuid(esc(sp.group)), studentId = uuid(esc(sp.student));
  const view = VIEWS.some(([slug]) => slug === requested && !(staff && (slug === "following" || slug === "people"))) ? requested : "all";
  const page = Math.max(1,Math.min(1000,Number.parseInt(esc(sp.page),10) || 1));
  const offset = (page-1)*SIZE;
  const sort = esc(sp.sort) === "oldest" ? "oldest" : "newest";
  const empty = { data: [], error: null };
  const blank = { data: null, error: null };
  const [threadRes, repliesRes, groupRes, directoryRes, followRes] = await Promise.all([
    threadId ? supabase.from("community_posts").select(columns).eq("id",threadId).is("parent_id",null).maybeSingle() : blank,
    threadId ? supabase.from("community_posts").select(columns).eq("parent_id",threadId).order("created_at",{ascending:sort === "oldest"}).order("id").range(offset,offset+SIZE) : empty,
    groupId && view === "groups" && !threadId ? supabase.from("community_groups").select("id,name,description,hidden").eq("id",groupId).maybeSingle() : blank,
    view === "groups" && !groupId && !threadId ? supabase.from("community_groups").select("id,name,description,hidden").order("created_at",{ascending:false}).order("id").range(offset,offset+SIZE) : empty,
    !staff ? supabase.from("community_follows").select("followed_id").eq("follower_id",user.id) : empty,
  ]);
  const thread = threadRes.data as Post | null;
  const group = groupRes.data as Group | null;
  const threadGroup = thread?.group_id;
  const threadGroupHidden = threadGroup ? (await supabase.from("community_groups").select("hidden").eq("id",threadGroup).maybeSingle()).data?.hidden : false;
  const [membershipRes, feedRes] = await Promise.all([
    group && !staff ? supabase.from("community_memberships").select("group_id").eq("student_id",user.id).eq("group_id",group.id).maybeSingle() : blank,
    !threadId && view !== "people" && (view !== "groups" || group) ? supabase.rpc("community_feed",{p_section: group ? "group" : view,p_group:group?.id || null,p_offset:offset}) : empty,
  ]);
  const failed = [threadRes,repliesRes,groupRes,directoryRes,followRes,membershipRes,feedRes].some((response) => response.error);
  if (!failed && ((threadId && !thread) || (!threadId && groupId && view === "groups" && !group))) notFound();
  const member = Boolean(membershipRes.data);
  const followed = new Set((followRes.data || []).map((row: { followed_id:string }) => row.followed_id));
  const posts = (feedRes.data || []) as Post[], replies = (repliesRes.data || []) as Post[], groups = (directoryRes.data || []) as Group[];
  const audience = (scope: string) => scope === "feedback" ? "Visible only to the student who opened this thread and the founders." : scope === "group" ? "Visible to group members and founders." : "Visible to registered students and founders. Your registered name appears with your post.";
  const selected = thread ? thread.scope === "group" ? "groups" : thread.scope : view;
  const reportId = view === "feedback" && !staff ? uuid(esc(sp.report)) || undefined : undefined;
  const pagination = (total: number, p: Record<string,string | null>) => (page > 1 || total > SIZE) && (
    <nav className="community-pages" aria-label="Page navigation">
      {page > 1 && <Link className="exec-button ghost" href={uri({...p,page:page-1})}><ArrowLeft size={14} /> Previous</Link>}
      <span className="community-muted">Page {page}</span>
      {total > SIZE && <Link className="exec-button ghost" href={uri({...p,page:page+1})}>Next <ArrowRight size={14} /></Link>}
    </nav>
  );
  const shown = [thread, ...replies, ...posts].filter((post): post is Post => Boolean(post));
  const shownIds = shown.map((post) => post.id);
  const authorIds = [...new Set(shown.map((post) => post.author_id))];
  const [reactionRes, photoRes] = await Promise.all([
    !staff && shownIds.length ? supabase.rpc("community_post_reactions", { p_ids: shownIds }) : empty,
    authorIds.length ? supabase.from("community_profiles").select("user_id").in("user_id", authorIds).not("photo_key", "is", null) : empty,
  ]);
  const stats = new Map(((reactionRes.data || []) as { post_id: string; likes: number | string; mine: number | null }[]).map((row) => [row.post_id, row]));
  const withPhoto = new Set(((photoRes.data || []) as { user_id: string }[]).map((row) => row.user_id));
  function card(post: Post, full = false) {
    const link = uri({thread:post.parent_id || post.id});
    const file = `/dashboard/messages/files/${post.id}`;
    const isImage = post.attachment_type?.startsWith("image/");
    const isVideo = post.attachment_type?.startsWith("video/");
    return (
      <article className={`community-card${post.hidden ? " community-hidden" : ""}`} key={post.id}>
        <div className="community-byline">
          <Avatar id={post.author_id} name={post.author_name} hasPhoto={withPhoto.has(post.author_id)} />
          <div><strong>{staff || post.author_is_founder ? post.author_name : <Link href={uri({view:"people",student:post.author_id})}>{post.author_name}</Link>}{post.author_is_founder && <ShieldCheck className="community-founder-mark" size={14} aria-label="Verified founder reply" />}</strong><time dateTime={post.created_at}>{date.format(new Date(post.created_at))}</time></div>
          {!post.parent_id && <span className="community-chip">{TOPICS[post.scope]}</span>}
          {post.hidden && <span className="community-chip">Hidden from students</span>}
        </div>
        {post.title && (full ? <h2>{post.title}</h2> : <h3><Link href={link}>{post.title}</Link></h3>)}
        <p className={`community-post-body${full ? "" : " community-excerpt"}`}>{post.body}</p>
        {post.attachment_name && <div className="community-file">
          {/* Authenticated, same-origin image streaming; the image optimizer cannot forward the user's session. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {full && isImage && <img loading="lazy" src={`${file}?preview=1`} alt={`Attachment: ${post.attachment_name}`} />}
          {full && isVideo && <video className="community-video" controls preload="metadata" playsInline src={`${file}?preview=1`} aria-label={`Video: ${post.attachment_name}`} />}
          <a href={file} download><FileText size={16} /> {post.attachment_name}</a>
        </div>}
        <div className="community-card-actions">
          {!full && <Link href={link} className="exec-button ghost"><MessageCircle size={14} /> View discussion</Link>}
          {!staff && post.scope !== "feedback" && post.author_id !== user.id && <ReactionButtons id={post.id} mine={stats.get(post.id)?.mine ?? null} likes={Number(stats.get(post.id)?.likes ?? 0)} />}
          {!staff && post.scope !== "feedback" && post.author_id !== user.id && !post.author_is_founder && (
            <Control intent="follow" id={post.id} enabled={!followed.has(post.author_id)} label={followed.has(post.author_id) ? "Unfollow" : "Follow student"} />
          )}
          {!staff && post.scope !== "feedback" && post.author_id !== user.id && <Link className="community-report" href={uri({view:"feedback",report:post.id})}>Report privately</Link>}
          {staff && <Control intent="moderate" id={post.id} enabled={!post.hidden} label={post.hidden ? "Restore visibility" : "Hide from students"} />}
        </div>
      </article>
    );
  }
  return (
    <div className="community">
      <header className="community-hero">
        <div className="community-kicker"><span /> {staff ? "FOUNDER WORKSPACE" : "STUDENT WORKSPACE"} / COMMUNITY</div>
        <h1>{staff ? "Community oversight" : "Discussions"}</h1>
        <p>{staff ? "Review student conversations, reply to private feedback, and hide posts when needed." : "Ask a question, share an experience, or find a group working toward the same goal."}</p>
        <span className="community-private"><ShieldCheck size={15} /> {staff ? "Founders only" : "Signed-in community"}</span>
      </header>
      <div className="community-layout">
        <aside className="community-side" aria-label="Discussion navigation">
          <nav>{VIEWS.filter(([slug]) => !(staff && (slug === "following" || slug === "people"))).map(([slug,label,Icon],index) => (
            <Link key={slug} className={`${selected === slug ? "on" : ""}${index === 2 || slug === "feedback" ? " community-nav-break" : ""}`} aria-current={selected === slug ? "page" : undefined} href={uri({view:slug})}><Icon size={17} /> {label}</Link>
          ))}</nav>
          <div className="community-side-note"><LockKeyhole size={16} /><div><strong>Who can see this?</strong><p>Founders can review discussions and attachments. Share only files you have permission to share. Students see the community feed and groups they join. Private feedback stays between its author and the founders.</p></div></div>
        </aside>
        <section className="community-main" aria-label="Discussion content">
          {failed ? <p className="community-error community-empty" role="alert">Discussions are unavailable. Ask a founder to check that the community database migration is installed, then refresh.</p> : thread ? <>
            <Link className="community-back" href={uri({view:threadGroup ? "groups" : thread.scope,group:threadGroup})}><ArrowLeft size={16} /> Back to {threadGroup ? "group" : thread.scope === "feedback" ? "private feedback" : "discussions"}</Link>
            {card(thread,true)}
            <div className="community-section-head" id="replies"><h2>Replies</h2><Link className="exec-button ghost" href={uri({thread:thread.id,sort:sort === "oldest" ? "newest" : "oldest"}) + "#replies"}>{sort === "oldest" ? "Oldest first · switch" : "Newest first · switch"}</Link></div>
            <div className="community-thread">{replies.slice(0,SIZE).map((post) => card(post,true))}</div>
            {replies.length === 0 && <p className="community-muted">No replies yet.</p>}
            {pagination(replies.length,{thread:thread.id,sort})}
            {!thread.hidden && !threadGroupHidden && <Composer scope={thread.scope} parent={thread.id} staff={staff} audience={audience(thread.scope)} />}
          </> : view === "people" && !staff ? (studentId ? <ProfileView supabase={supabase} userId={user.id} studentId={studentId} base={base} /> : <PeopleView supabase={supabase} userId={user.id} base={base} />) : view === "groups" ? group ? <>
            <Link className="community-back" href={uri({view:"groups"})}><ArrowLeft size={16} /> All peer groups</Link>
            <section className="community-card community-section-head"><div><div className="community-kicker">PEER SUPPORT GROUP</div><h2>{group.name}</h2><p>{group.description}</p>{group.hidden && <span className="community-chip">Hidden from students</span>}</div>
              {staff && <Control intent="moderate-group" id={group.id} enabled={!group.hidden} label={group.hidden ? "Restore group" : "Hide group"} />}
              {!staff && <Control intent="membership" id={group.id} enabled={!member} label={member ? "Leave group" : "Join group"} primary={!member} />}
            </section>
            {!member && !staff ? <div className="community-empty"><LockKeyhole size={25} /><h3>Join to view discussions</h3><p>Membership is open to registered students. Posts and files are visible only to members and founders.</p></div> : <>
              {!staff && <Composer scope="group" group={group.id} staff={false} audience={audience("group")} />}
              {posts.length ? posts.slice(0,SIZE).map((post) => card(post)) : <div className="community-empty"><MessageCircle size={25} /><h3>No group discussions yet</h3></div>}
              {pagination(posts.length,{view:"groups",group:group.id})}
            </>}
          </> : <>
            <div className="community-section-head"><div><h2>Peer support groups</h2><p className="community-muted">Find a study group and join the conversation.</p></div></div>
            {!staff && <details className="community-details"><summary>Create a group</summary><GroupForm /></details>}
            {groups.length ? <div className="community-group-grid">{groups.slice(0,SIZE).map((g) => <Link href={uri({view:"groups",group:g.id})} key={g.id} className="community-card community-group"><UsersRound size={22} /><h3>{g.name}</h3><p>{g.description}</p>{g.hidden && <span className="community-chip">Hidden</span>}<span>Open group <ArrowRight size={14} /></span></Link>)}</div> : <div className="community-empty"><UsersRound size={25} /><h3>No peer groups yet</h3><p>{staff ? "Student-created groups will appear here." : "Create a group to study together or share support around a topic."}</p></div>}
            {pagination(groups.length,{view:"groups"})}
          </> : <>
            <div className="community-section-head"><div><h2>{VIEWS.find(([slug]) => slug === view)?.[1]}</h2><p className="community-muted">{view === "following" ? "Discussions by students you follow, from spaces you can access." : audience(view)}</p></div></div>
            {!staff && view !== "following" && <details className="community-details" open={Boolean(reportId)}><summary>{view === "feedback" ? "Write private feedback" : "Start a new discussion"}</summary><Composer key={view + (reportId || "")} scope={view} staff={staff} audience={audience(view)} reportId={reportId} /></details>}
            {posts.length ? posts.slice(0,SIZE).map((post) => card(post)) : <div className="community-empty"><MessageCircle size={27} /><h3>{view === "following" ? "Your following feed is empty" : view === "feedback" ? "No private feedback yet" : "No discussions yet"}</h3><p>{view === "following" ? "Use Follow student next to a post to see that student’s discussions here." : view === "feedback" ? "Private threads and replies from founders will appear here." : "When students post in this space, their conversations will appear here."}</p></div>}
            {pagination(posts.length,{view})}
          </>}
        </section>
      </div>
    </div>
  );
}
