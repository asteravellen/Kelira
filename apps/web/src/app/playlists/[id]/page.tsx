"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, ListVideo, LoaderCircle, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { fetchPlaylist, messageFrom, removeVideoFromPlaylist } from "@/lib/api";
import type { PlaylistDetail } from "@/lib/api";
import { VideoCard } from "@/components/VideoCard";

export default function PlaylistDetailPage(){
 const id=useParams<{id:string}>().id;
 const router=useRouter();
 const {token,user,openAuth}=useApp();
 const [playlist,setPlaylist]=useState<PlaylistDetail|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 useEffect(()=>{const controller=new AbortController();setLoading(true);void fetchPlaylist(id,token||undefined,controller.signal).then(setPlaylist).catch(cause=>{if(!controller.signal.aborted)setError(messageFrom(cause));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[id,token]);
 async function remove(videoId:string){if(!token||busy)return;setBusy(true);setError("");try{await removeVideoFromPlaylist(id,videoId,token);setPlaylist(current=>current?{...current,items:current.items.filter(video=>video.id!==videoId),total:Math.max(0,current.total-1)}:current);}catch(cause){setError(messageFrom(cause));}finally{setBusy(false);}}
 if(loading)return <div className="discovery-loading"><LoaderCircle className="spin-icon"/>Loading playlist…</div>;
 if(!playlist)return <div className="playlist-not-found"><ListVideo size={28}/><h1>Playlist unavailable</h1><p>{error||"This playlist may be private or no longer exist."}</p><Link className="secondary-button" href="/playlists"><ArrowLeft size={15}/> Back to playlists</Link></div>;
 return <div className="playlist-detail-page">
  <Link className="playlist-back" href="/playlists"><ArrowLeft size={16}/> All playlists</Link>
  <header className="playlist-detail-heading"><div className="playlist-detail-art"><ListVideo size={38}/></div><div><span className="eyebrow">PLAYLIST · {playlist.visibility==="PUBLIC"?"PUBLIC":"PRIVATE"}</span><h1>{playlist.title}</h1><p>{playlist.description||"A collection of videos on Kelira."}</p><small>By {playlist.owner.displayName} · {playlist.total} {playlist.total===1?"video":"videos"}</small></div></header>
  {error&&<p className="library-error" role="alert">{error}</p>}
  {playlist.items.length?<div className="playlist-video-list">{playlist.items.map((video,index)=><article className="playlist-video-item" key={video.id}><VideoCard video={video} index={index} variant="row"/>{playlist.mine&&<button className="library-remove" onClick={()=>void remove(video.id)} disabled={busy} aria-label={`Remove ${video.title}`}><Trash2 size={16}/></button>}</article>)}</div>:<div className="library-empty"><div className="library-icon"><ListVideo size={24}/></div><h3>This playlist is empty.</h3><p>Open a video and add it to this collection to build your queue.</p></div>}
 </div>;
}
