import { redirect } from 'next/navigation';

type SignupPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function toQueryString(searchParams: Record<string, string | string[] | undefined>) {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(searchParams)) {
        if (Array.isArray(value)) {
            for (const item of value) {
                params.append(key, item);
            }
            continue;
        }

        if (typeof value === 'string') {
            params.set(key, value);
        }
    }

    const query = params.toString();
    return query ? `/login?${query}` : '/login';
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
    redirect(toQueryString(await searchParams));
}
