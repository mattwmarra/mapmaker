<span class="spinner" role="status" aria-label="Loading"></span>

<style>
  .spinner {
    width: 14px;
    height: 14px;
    border: 2px solid rgb(255 255 255 / 0.15);
    border-top-color: var(--accent);
    border-radius: 50%;
    box-sizing: border-box;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
