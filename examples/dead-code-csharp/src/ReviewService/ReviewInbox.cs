namespace DeadCodeSample.ReviewService;

public sealed class ReviewInbox
{
    private readonly List<ReviewRequest> requests = [];

    public IReadOnlyList<ReviewRequest> Requests => requests;

    public void Add(ReviewRequest request)
    {
        requests.Add(request);
    }
}
