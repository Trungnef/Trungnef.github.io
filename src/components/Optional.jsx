import { Component, Suspense } from "react";

// Something the page can do without: nothing stands in its place while it loads, and
// if it breaks it disappears instead of taking the whole page with it.
export default class Optional extends Component {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    return this.state.broken ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}
