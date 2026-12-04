import ManagementPage from '@/components/management/ManagementPage';
export default async function Page({params,searchParams}:{params:{module:string};searchParams:{page?:string}}){const page=Math.min(100000,Math.max(1,Math.floor(Number(searchParams.page)||1)));return <ManagementPage module={params.module} page={page}/>}
