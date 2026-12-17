<template>
  <footer class="civic-site-footer">
    <div class="grid-container civic-container civic-site-footer__inner">
      <nav aria-label="Project information">
        <ul class="civic-site-footer__links">
          <li><NuxtLink to="/data">Data</NuxtLink></li>
          <li><NuxtLink to="/methodology">Methodology</NuxtLink></li>
          <li><NuxtLink to="/about">About this demonstration</NuxtLink></li>
          <li>
            <a
              href="https://github.com/themightychris/philly-gun-violence-dashboard/tree/static-duckdb"
              rel="external"
            >Source code of this fork</a>
          </li>
          <li>
            <a
              href="https://www.nickhand.dev/philly-gun-violence-map/"
              rel="external"
            >Official dashboard by Nick Hand</a>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
</template>
