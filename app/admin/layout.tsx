export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-gray-200 rounded-xl p-6 text-center">
        <h1 className="text-lg font-bold text-gray-900 mb-2">CMS Backend Offline</h1>
        <p className="text-sm text-gray-600">
          Supabase-backed CMS routes are currently disabled while rebuilding backend storage.
        </p>
        <div className="sr-only">{children}</div>
      </div>
    </div>
  );
}
