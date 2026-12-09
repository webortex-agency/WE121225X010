const roleHome = (userInfo) => {
  const role = userInfo?.user?.role || userInfo?.role;
  switch (role) {
    case 'founder':
      return '/founder-dashboard';
    case 'admin':
      return '/admin-dashboard';
    case 'manager':
    case 'producer': {
      const movieId = userInfo?.user?.assigned_movie_id || userInfo?.assigned_movie_id;
      return movieId ? `/movie-manager-dashboard/${movieId}` : '/movie-manager-dashboard';
    }
    case 'exhibitor':
      return '/entry';
    default:
      return '/';
  }
};

export default roleHome;
