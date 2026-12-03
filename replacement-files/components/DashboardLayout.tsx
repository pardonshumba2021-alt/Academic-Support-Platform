// Private route layouts own the navigation, header, and authorization boundary.
// Kept as a server component so legacy pages may still pass icon components.
export default function DashboardLayout({children}:{children:React.ReactNode;title:string;nav?:{href:string;label:string;icon?:any}[]}){
 return <div className="legacy-workspace-content">{children}</div>;
}
