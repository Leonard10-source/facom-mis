<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\ContactRequest;
use App\Models\PublicPage;
use App\Models\PublicPost;
use App\Support\AuthorizesMenuAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PortalController extends Controller
{
    use AuthorizesMenuAccess;

    public function publicPortal(): JsonResponse
    {
        return response()->json([
            'pages' => PublicPage::query()
                ->where('status', 'published')
                ->latest('published_at')
                ->get(),
            'posts' => PublicPost::query()
                ->where('status', 'published')
                ->latest('published_at')
                ->limit(12)
                ->get(),
        ]);
    }

    public function storePublicContact(Request $request): JsonResponse
    {
        $contact = ContactRequest::query()->create($request->validate([
            'full_name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:80'],
            'subject' => ['required', 'string', 'max:220'],
            'message' => ['required', 'string', 'max:5000'],
        ]));

        AuditLog::record($request, 'public_contact.create', $contact);

        return response()->json(['message' => 'Votre demande a ete envoyee.', 'contact' => $contact], 201);
    }

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'portal', 'read');
        $pages = PublicPage::query()->latest()->get();
        $posts = PublicPost::query()->latest()->get();
        $contacts = ContactRequest::query()->with('assignee')->latest()->limit(100)->get();
        $drafts = $posts->where('status', 'draft')->count() + $pages->where('status', 'draft')->count();
        $publishedWithoutExcerpt = $posts->where('status', 'published')->filter(fn (PublicPost $post) => blank($post->excerpt))->count()
            + $pages->where('status', 'published')->filter(fn (PublicPage $page) => blank($page->excerpt))->count();

        return response()->json([
            'pages' => $pages,
            'posts' => $posts,
            'contacts' => $contacts,
            'summary' => [
                'published_pages' => $pages->where('status', 'published')->count(),
                'published_posts' => $posts->where('status', 'published')->count(),
                'new_contacts' => $contacts->where('status', 'new')->count(),
                'pending_publications' => $drafts,
                'published_without_excerpt' => $publishedWithoutExcerpt,
            ],
            'statistics' => [
                'posts_by_type' => $posts->groupBy('post_type')->map(fn ($items, $type) => ['type' => $type, 'total' => $items->count()])->values(),
                'content_by_language' => $posts->concat($pages)->groupBy('language')->map(fn ($items, $language) => ['language' => $language, 'total' => $items->count()])->values(),
                'recent_contacts' => $contacts->take(8)->values(),
            ],
        ]);
    }

    public function storePage(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'portal', 'create');

        $data = $request->validate([
            'slug' => ['nullable', 'string', 'max:160', 'unique:public_pages,slug'],
            'title' => ['required', 'string', 'max:220'],
            'language' => ['required', Rule::in(['fr', 'en'])],
            'excerpt' => ['nullable', 'string'],
            'content' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
        ]);

        abort_if($data['status'] === 'published' && blank($data['content'] ?? null), 422, 'Une page publiee doit avoir un contenu.');

        $data['slug'] = blank($data['slug'] ?? null) ? Str::slug($data['title']).'-'.Str::lower(Str::random(4)) : $data['slug'];
        $data['published_at'] = $data['status'] === 'published' ? now() : null;
        $page = PublicPage::query()->create($data);
        AuditLog::record($request, 'public_page.create', $page);

        return response()->json(['page' => $page], 201);
    }

    public function storePost(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'portal', 'create');

        $data = $request->validate([
            'slug' => ['nullable', 'string', 'max:180', 'unique:public_posts,slug'],
            'title' => ['required', 'string', 'max:220'],
            'post_type' => ['required', Rule::in(['news', 'publication', 'story', 'press'])],
            'language' => ['required', Rule::in(['fr', 'en'])],
            'excerpt' => ['nullable', 'string'],
            'content' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
            'cover_image' => ['nullable', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp'],
        ]);

        abort_if($data['status'] === 'published' && blank($data['content'] ?? null), 422, 'Une publication publiee doit avoir un contenu.');

        if ($request->hasFile('cover_image')) {
            $data['cover_image_path'] = $request->file('cover_image')->store('portal', 'public');
        }

        $data['slug'] = blank($data['slug'] ?? null) ? Str::slug($data['title']).'-'.Str::lower(Str::random(4)) : $data['slug'];
        $data['published_at'] = $data['status'] === 'published' ? now() : null;
        unset($data['cover_image']);

        $post = PublicPost::query()->create($data);
        AuditLog::record($request, 'public_post.create', $post);

        return response()->json(['post' => $post], 201);
    }
}
