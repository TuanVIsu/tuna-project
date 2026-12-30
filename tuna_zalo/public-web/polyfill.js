(function () {
  if (typeof window.Iterator === "undefined") {
    window.Iterator = function () {};
    window.Iterator.prototype = Object.getPrototypeOf([][Symbol.iterator]());
  }
  if (typeof Promise.withResolvers === "undefined") {
    Promise.withResolvers = function () {
      var resolve, reject;
      var promise = new Promise(function (res, rej) {
        resolve = res;
        reject = rej;
      });
      return { promise: promise, resolve: resolve, reject: reject };
    };
  }
})();
