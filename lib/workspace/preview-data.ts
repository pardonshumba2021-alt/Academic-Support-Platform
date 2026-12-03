import type {ExecutiveData} from "./model";
export function previewData():ExecutiveData{
 const now=new Date("2026-12-03T12:00:00Z");
 const monthly=Array.from({length:6},(_,i)=>{const d=new Date(now);d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-5+i);return {label:d.toLocaleDateString("en",{month:"short",timeZone:"UTC"}),key:d.toISOString().slice(0,7),count:[9,14,11,22,18,28][i]}});
 const day=(days:number)=>new Date(now.getTime()+days*86400000).toISOString();
 return {name:"Founder",people:128,orders:142,enquiries:18,reviewCount:5,preview:true,errors:[],generatedAt:now.toISOString(),monthly,
 records:[
  {id:"ASP-0042",title:"Research methodology guidance",subtitle:"Illustrative request · Undergraduate",status:"in_progress",deadline:day(5),created_at:day(-5)},
  {id:"ASP-0041",title:"Statistics & analysis instruction",subtitle:"Illustrative request · Postgraduate",status:"under_review",deadline:day(8),created_at:day(-7)},
  {id:"ASP-0040",title:"Referencing & citation guidance",subtitle:"Illustrative request · Undergraduate",status:"completed",deadline:day(-1),created_at:day(-9)},
  {id:"ASP-0039",title:"Study skills coaching",subtitle:"Illustrative request · Undergraduate",status:"submitted",deadline:day(12),created_at:day(-10)},
 ],audit:[
  {id:"example-1",action:"example_profile_updated",entity_type:"Illustrative event · profiles",created_at:day(0)},
  {id:"example-2",action:"example_order_reviewed",entity_type:"Illustrative event · orders",created_at:day(-1)},
  {id:"example-3",action:"example_content_saved",entity_type:"Illustrative event · content",created_at:day(-2)},
 ]};
}
