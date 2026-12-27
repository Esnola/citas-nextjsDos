import "server-only";
import { db } from "@/server/db";
import { publicReadiness } from "./scheduling";
/** ¿Están habilitadas las citas online? Si no se puede saber, no. */
export async function bookingOpen(){
 try{return (await publicReadiness(db())).enabled;}catch{return false;}
}
