"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Eye, EyeOff, ListVideo, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { createPlaylist, deletePlaylist, fetchPlaylists, messageFrom } from "@/lib/api";
import type { PlaylistSummary } from "@/lib/api";
import { timeAgo } from "@/lib/format";

export default function PlaylistsPage() {
  const { user, token, openAuth } = useApp();
  const [items,setItems]=useState<PlaylistSummary[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [visibility,setVisibility]=useState<"PRIVATE"|"PUBLIC">("PRIVATE");
  const load=useCallback(async()=>{if(!token){setLoading(false);return;}setLoading(true);setError("");try{const result=await fetchPlaylists(token);setItems(result.items);}catch(cause){setError(messageFrom(cause));}finally{setLoading(false);}},[token]);
  useEffect(()=>{void load();},[load]);
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!token||busy)return;setBusy(true);setError("");try{const item=await createPlaylist(token,{title,description,visibility});setItems(current=>[item,...current]);setTitle("");setDescription("");}catch(cause){setError(messageFrom(cause));}finally{setBusy(false);}}
  async function remove(id:string){if(!token||busy||!window.confirm("Delete this playlist? Its videos will not be deleted."))return;setBusy(true);setError("");try{await deletePlaylist(id,token);setItems(current=>current.filter(item=>item.id!==id));}catch(cause){setError(messageFrom(cause));}finally{setBusy(false);}}
  if(!user)return <section className="library-gate"><div className="library-icon"><ListVideo size={24}/></div><span className="eyebrow">YOUR COLLECTIONS</span><h1>Build your own watchlists.</h1><p>Sign in to create private collections or share public playlists with other viewers.</p><button className="upload-button" onClick={openAuth}>Sign in to manage playlists</button></section>;
  return <div className="playlist-page">
    <header className="discovery-heading"><div><span className="eyebrow">YOUR COLLECTIONS</span><h1><ListVideo size={27}/> Playlists</h1><p className="subheading">Collect videos into a queue that makes sense to you.</p></div></header>
    <section className="playlist-create">
      <div className="playlist-create-heading"><div className="playlist-icon"><Plus size={18}/></div><div><h2>Create a playlist</h2><p>Start a new collection. You can add videos from their watch pages.</p></div></div>
      <form onSubmit={submit}>
        <label>Playlist name<input value={title} onChange={event=>setTitle(event.target.value)} maxLength={80} minLength={1} placeholder="e.g. Weekend watchlist" required/></label>
        <label>Description <span>Optional</span><input value={description} onChange={event=>setDescription(event.target.value)} maxLength={500} placeholder="What is this collection about?"/></label>
        <label>Visibility<select value={visibility} onChange={event=>setVisibility(event.target.value as "PRIVATE"|"PUBLIC")}><option value="PRIVATE">Private — only you</option><option value="PUBLIC">Public — anyone with the link</option></select></label>
        <button className="upload-button" disabled={busy||!title.trim()}><Plus size={16}/>{busy?"Creating…":"Create playlist"}</button>
      </form>
    </section>
    {error&&<p className="library-error" role="alert">{error}</p>}
    <section className="playlist-list-section"><div className="library-section-head"><div><h2>Your playlists</h2><span>{items.length} collections</span></div></div>
      {loading?<div className="discovery-loading"><LoaderCircle className="spin-icon"/>Loading playlists…</div>:items.length===0?<div className="library-empty"><div className="library-icon"><ListVideo size={24}/></div><h3>Your first playlist is waiting.</h3><p>Create a collection above, then add videos from any watch page.</p></div>
      :<div className="playlist-grid">{items.map(item=><article className="playlist-card" key={item.id}><Link href={`/playlists/${item.id}`} className="playlist-card-main"><div className="playlist-card-art"><ListVideo size={28}/><span>{item.videoCount} {item.videoCount===1?"video":"videos"}</span></div><div className="playlist-card-info"><h3>{item.title}</h3><p>{item.description||"No description"}</p><small>{item.visibility==="PUBLIC"?<><Eye size={12}/> Public</>:<><EyeOff size={12}/> Private</>} · Updated {timeAgo(item.updatedAt)}</small></div></Link><button className="library-remove" onClick={()=>void remove(item.id)} disabled={busy} aria-label={`Delete ${item.title}`}><Trash2 size={16}/></button></article>)}</div>}
    </section>
  </div>;
}
