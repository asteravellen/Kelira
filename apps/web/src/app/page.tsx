"use client";

import { useMemo, useState } from "react";
import {
  Bell, Bookmark, Compass, Flame, Home, Library, ListVideo, Menu,
  Mic2, Play, Plus, Search, Settings2, ShieldCheck, Sparkles,
  Subtitles, ThumbsUp, Video, Radio, Clock3
} from "lucide-react";

const videos = [
  { title: "A quiet journey through the Norwegian fjords", creator: "Northbound Studio", views: "1.2M views", age: "2 days ago", duration: "18:42", category: "Travel", image: "photo-1464822759023-fed622ff2c3b", avatar: "N" },
  { title: "The art of making things slowly", creator: "Maya Creates", views: "842K views", age: "1 week ago", duration: "12:08", category: "Lifestyle", image: "photo-1441986300917-64674bd600d8", avatar: "M" },
  { title: "Inside the world's most beautiful libraries", creator: "Open Pages", views: "628K views", age: "3 days ago", duration: "24:16", category: "Culture", image: "photo-1507842217343-583bb7270b66", avatar: "O" },
  { title: "A cinematic walk through Kyoto at sunrise", creator: "Somewhere Else", views: "2.4M views", age: "5 days ago", duration: "09:31", category: "Travel", image: "photo-1493976040374-85c8e12f0c0e", avatar: "S" },
  { title: "Building a tiny cabin in the forest", creator: "Field Notes", views: "391K views", age: "4 days ago", duration: "31:52", category: "Design", image: "photo-1449158743715-0a90ebb6d2d8", avatar: "F" },
  { title: "How music changes the way we remember", creator: "The Curious Mind", views: "956K views", age: "1 day ago", duration: "16:03", category: "Education", image: "photo-1511379938547-c1f69419868d", avatar: "C" },
  { title: "A weekend cooking over an open fire", creator: "Good Gatherings", views: "517K views", age: "6 days ago", duration: "14:27", category: "Food", image: "photo-1555939594-58d7cb561ad1", avatar: "G" },
  { title: "The hidden geometry of great architecture", creator: "Form & Function", views: "1.1M views", age: "2 weeks ago", duration: "21:10", category: "Design", image: "photo-1511818966892-d7d671e672a2", avatar: "F" },
  { title: "A slower morning: coffee, light, and focus", creator: "Studio Sunday", views: "274K views", age: "12 hours ago", duration: "08:44", category: "Lifestyle", image: "photo-1495474472287-4d71bcdd2085", avatar: "S" }
];

const categories = ["For you", "Music", "Travel", "Gaming", "Education", "Lifestyle", "Design", "Food", "Culture"];

export default function HomePage() {
  const [activeCategory, setActiveCategory] = useState("For you");
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => videos.filter((video) => {
    const categoryMatch = activeCategory === "For you" || video.category === activeCategory;
    const queryMatch = (video.title + " " + video.creator).toLowerCase().includes(query.toLowerCase());
    return categoryMatch && queryMatch;
  }), [activeCategory, query]);

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Reelo home">
          <span className="brand-mark"><Play size={17} fill="currentColor" strokeWidth={0} /></span>
          <span>reelo</span>
        </a>
        <label className="search-wrap">
          <Search size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search videos, creators..." aria-label="Search videos" />
          <Mic2 size={17} />
        </label>
        <div className="top-actions">
          <button className="icon-button hide-mobile" aria-label="Notifications"><Bell size={19} /></button>
          <button className="icon-button hide-mobile" aria-label="Settings"><Settings2 size={19} /></button>
          <div className="avatar">R</div>
        </div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <div className="nav-label">DISCOVER</div>
          <a className="nav-item active" href="#"><Home size={18} /> Home</a>
          <a className="nav-item" href="#videos"><Compass size={18} /> Explore</a>
          <a className="nav-item" href="#shorts"><Flame size={18} /> Shorts</a>
          <a className="nav-item" href="#live"><Radio size={18} /> Live</a>
          <div className="nav-label">YOUR SPACE</div>
          <a className="nav-item" href="#library"><Library size={18} /> Library</a>
          <a className="nav-item" href="#history"><Clock3 size={18} /> History</a>
          <a className="nav-item" href="#saved"><Bookmark size={18} /> Saved videos</a>
          <a className="nav-item" href="#playlists"><ListVideo size={18} /> Playlists</a>
          <div className="nav-label">CREATE</div>
          <a className="nav-item" href="#studio"><Video size={18} /> Creator Studio</a>
          <a className="nav-item" href="#community"><Sparkles size={18} /> Community</a>
          <div className="sidebar-note"><ShieldCheck size={17} style={{ verticalAlign: "middle", marginRight: 6 }} /> A calmer place for videos. No ads, no subscriptions — just creators and their work.</div>
        </aside>

        <main className="main">
          <section className="welcome">
            <div>
              <div className="eyebrow">YOUR DAILY DISCOVERY</div>
              <h1>Find something worth watching.</h1>
              <p className="subheading">Fresh perspectives, thoughtful creators, and stories from everywhere.</p>
            </div>
            <button className="upload-button" onClick={() => alert("Creator uploads are coming in a later Reelo milestone.")}><Plus size={17} /> Upload</button>
          </section>

          <section className="hero">
            <div className="hero-copy">
              <span className="hero-tag">EDITOR&apos;S PICK · THIS WEEK</span>
              <h2>Somewhere, the world is still wonderfully wild.</h2>
              <p>Take a moment away from the noise. Explore landscapes, people, and stories that make the world feel a little bigger.</p>
              <button className="play-feature" onClick={() => alert("Video playback will be connected when the streaming service is implemented.")}><Play size={15} fill="currentColor" /> Explore the story</button>
            </div>
          </section>

          <section id="videos">
            <div className="section-head">
              <h2>Recommended for you</h2>
              <a className="text-link" href="#videos">Explore all</a>
            </div>
            <div className="chips">
              {categories.map((category) => <button key={category} onClick={() => setActiveCategory(category)} className={activeCategory === category ? "chip selected" : "chip"}>{category}</button>)}
            </div>
            <div className="section-head" style={{ marginTop: 22 }}>
              <h2>{activeCategory === "For you" ? "Picked for your next break" : activeCategory}</h2>
              <span className="text-link">{filtered.length} videos</span>
            </div>
            <div className="video-grid">
              {filtered.map((video, index) => (
                <article className="video-card" key={video.title}>
                  <div className="thumb">
                    <img src={`https://images.unsplash.com/${video.image}?auto=format&fit=crop&w=900&q=80`} alt="" />
                    <span className="duration">{video.duration}</span>
                  </div>
                  <div className="video-info">
                    <div className="creator-avatar">{video.avatar}</div>
                    <div>
                      <p className="video-title">{video.title}</p>
                      <div className="video-meta">{video.creator}<br />{video.views} · {video.age}</div>
                    </div>
                  </div>
                </article>
              ))}
              {filtered.length === 0 && <p style={{ color: "var(--muted)", gridColumn: "1 / -1", padding: 20 }}>No videos match this search yet.</p>}
            </div>
          </section>
        </main>
      </div>

      <nav className="bottom-nav">
        <a className="active" href="#"><Home size={19} />Home</a>
        <a href="#videos"><Compass size={19} />Explore</a>
        <a href="#shorts"><Flame size={19} />Shorts</a>
        <a href="#library"><Library size={19} />Library</a>
      </nav>
    </div>
  );
}
