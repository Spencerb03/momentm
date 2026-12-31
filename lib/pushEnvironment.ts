// Only the reviewed Vercel branch and project pairings may register devices.
// Never use a project URL supplied in a push request.
export function pushProject(
  environment = process.env.VERCEL_ENV,
  branch = process.env.VERCEL_GIT_COMMIT_REF,
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
) {
  if (environment === "production" && branch === "main" &&
      url === "https://ccsmcwzkebypdcyscupc.supabase.co") return url;
  if (environment === "preview" && branch === "feat/iphone-pwa" &&
      url === "https://nnyjgksukpklobtmcqwt.supabase.co") return url;
  return null;
}
